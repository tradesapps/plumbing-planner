import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { heightRange, measure } from "../../src/triple/height-range";
import {
  outletBox,
  corners,
  sources,
  type Delta,
} from "../../src/triple/outlet-box";
import { parameterize } from "../../src/triple/box-solve";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";

function probe(key: string) {
  const q = ([...a, ...b] as Challenge[]).find((v) => v.id === key)!;
  const p = heightRange(q).p!;
  return { q, p };
}
it.each([
  ["A05", "single"],
  ["B25", "split"],
  ["B29", "single"],
])(
  "recuts %s over both references with one fixed set of rolls",
  (id, status) => {
    const { q, p } = probe(id);
    const box = outletBox(q, p, false);
    expect(box.status).toEqual(status);
    expect(box.margin).toBeGreaterThan(1e-8);
    for (const ref of sources)
      for (const d of [...corners, [0.052, -0.059, 0.017] as Delta]) {
        const v = box.at(d, ref);
        expect(v.s.end).toEqual({
          x: q.s.end.x + d[0],
          y: q.s.end.y + d[1],
          z: q.s.end.z + d[2],
          grade: q.s.end.grade,
        });
        expect(v.build.rolls).toEqual(p.build.rolls);
        expect(v.check.screened).toBe(true);
        expect(v.exposed).toBeGreaterThanOrEqual(0.25);
        if (q.gate) {
          expect(v.check.centers[1].x).toBeGreaterThanOrEqual(q.gate.left);
          expect(v.check.centers[1].x).toBeLessThanOrEqual(q.gate.right);
        }
      }
  },
);
it("holds a selected pipe exactly even when converting fitted parts", () => {
  const { q, p } = probe("A03");
  const start = measure(q, p, 0, "family");
  const box = outletBox(q, p, true, start.build.cuts[0]);
  expect(box.status).toBe("pinned");
  for (const ref of sources)
    for (const d of [...corners, [0, -1 / 256, 1 / 17] as Delta]) {
      const v = box.at(d, ref);
      expect(v.check.starts[0].equals(start.check.starts[0])).toBe(true);
      expect(v.check.ends[0].equals(start.check.ends[0])).toBe(true);
      expect(v.build.cuts[0]).toBe(start.build.cuts[0]);
    }
  expect(() => box.at([0.062501, 0, 0], "family")).toThrow();
});
it("keeps a missed corner separate from nominal success", () => {
  const { q, p } = probe("A05");
  const box = outletBox(q, p, true);
  expect(box.status).toBe("open");
  const f = box.failure[0];
  expect(box.reading(f.d, f.source)).toBeNull();
  expect(box.reading([0, 0, 0], "family")?.ok).toBe(true);
  expect(() => box.at(f.d, f.source)).toThrow();
  expect(outletBox(q, p, false).at(f.d, f.source).ok).toBe(true);
});
it("pins a non-nominal user selection without resetting to the reported drop", () => {
  const { q, p } = probe("A03");
  const d: Delta = [0.01, 0.02, -0.01];
  const start = outletBox(q, p, false).at(d, "print");
  const pin = outletBox(q, p, true, start.build.cuts[0]);
  expect(pin.fixed).not.toBe(measure(q, p, 0, "family").build.cuts[0]);
  expect(pin.reading(d, "print")?.build.cuts[0]).toBe(start.build.cuts[0]);
});
it("rejects rank loss instead of treating it as a proof", () => {
  expect(
    parameterize(
      [new V(1, 0, 0), new V(0, 0, 1), new V(0, 0, 1)],
      new V(),
      null,
    ),
  ).toBeNull();
});
