import { it, expect } from "vitest";
import { heightRange } from "../../src/triple/height-range";
import { dropChoice } from "../../src/triple/drop-choice";
import { outletBox, corners, sources } from "../../src/triple/outlet-box";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
function trial(id: string) {
  const q = ([...a, ...b] as Challenge[]).find((t) => t.id === id)!;
  const p = heightRange(q).p!;
  return { q, p, r: dropChoice(q, p) };
}
it.each(["A05", "A35", "B26", "B29"])(
  "holds a better drop cut after an unresolved nominal test for %s",
  (id) => {
    const { q, p, r } = trial(id);
    expect(outletBox(q, p, true).status).toBe("open");
    expect(r.status).toBe("verified");
    const v = r.choice!;
    expect(v.length).toBeGreaterThanOrEqual(r.outer!.low!.value);
    expect(v.length).toBeLessThanOrEqual(r.outer!.high!.value);
    for (const ref of sources)
      for (const d of corners) {
        const next = v.box.at(d, ref);
        expect(next.build.cuts[0]).toBe(v.length);
        expect(next.build.rolls).toEqual(p.build.rolls);
        expect(next.check.screened).toBe(true);
      }
  },
);
it("separates two incompatible readings from a single corner conflict", () => {
  const { q, p, r } = trial("A14");
  expect(r.status).toBe("conflict");
  expect(r.outer!.one).toBe(false);
  expect(r.outer!.low!.value - r.outer!.high!.value).toBeGreaterThan(0.17);
  const loose = outletBox(q, p, false);
  for (const bound of [r.outer!.low!, r.outer!.high!]) {
    expect(loose.reading(bound.d, bound.source)?.ok).toBe(true);
  }
  const other = trial("A04").r;
  expect(other.status).toBe("conflict");
  expect(other.outer!.one).toBe(true);
  expect(other.outer!.low!.d).toEqual(other.outer!.high!.d);
});
it("reports the corner shape assumption that changes A02", () => {
  const { r } = trial("A02");
  expect(r.status).toBe("profile");
  expect(r.outer!.low!.reason).toBe("first corner below deck");
  expect(r.outer!.low!.value).toBeCloseTo(5.6875, 6);
  expect(r.outer!.high!.value).toBeCloseTo(5.63402, 5);
});
it("treats a compatible individual linear bound as necessary only", () => {
  const { q, p, r } = trial("A01");
  expect(r.status).toBe("conflict");
  expect(r.outer!.one).toBe(false);
  expect(outletBox(q, p, false).status).toBe("open");
});
