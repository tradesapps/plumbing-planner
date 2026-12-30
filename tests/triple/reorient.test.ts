import { it, expect } from "vitest";
import { reorient } from "../../src/triple/reorient";
import { heightRange } from "../../src/triple/height-range";
import { outletBox, corners, sources } from "../../src/triple/outlet-box";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
function original(id: string) {
  const q = ([...a, ...b] as Challenge[]).find((x) => x.id === id)!;
  const p = heightRange(q).p!;
  const baseline = outletBox(q, p, true);
  expect(baseline.status).toBe("open");
  return { q, fixed: baseline.fixed };
}
it.each(["A22", "B20", "B28"])(
  "recovers %s with both ends of the drop held between whole degrees",
  (id) => {
    const { q, fixed } = original(id);
    expect(reorient(q, fixed, 1).box).toBeNull();
    const { box, p } = reorient(q, fixed);
    expect(box?.status).toBe("pinned");
    for (const ref of sources)
      for (const d of corners) {
        const v = box!.at(d, ref);
        expect(v.build.cuts[0]).toBe(fixed);
        expect(v.build.rolls).toEqual(p!.build.rolls);
        expect(v.check.starts[0].toArray()).toEqual([36, 3.9375, 0]);
        expect(v.check.ends[0].toArray()).toEqual([36, 3.9375 - fixed, 0]);
        expect(v.check.centers[1].x).toBeGreaterThanOrEqual(q.gate!.left);
        expect(v.check.centers[1].x).toBeLessThanOrEqual(q.gate!.right);
      }
  },
);
it("keeps a new pin separate from the original B22 drop", () => {
  const { q, fixed } = original("B22");
  expect(reorient(q, fixed).box).toBeNull();
  expect(reorient(q).box!.fixed).toBeCloseTo(7.08855756, 7);
  expect(reorient(q).box!.fixed).not.toBe(fixed);
});
it("leaves an empty sample set unresolved and rejects invalid pins", () => {
  const { q } = original("A14");
  expect(reorient(q).box).toBeNull();
  expect(() => reorient(q, NaN)).toThrow();
});
