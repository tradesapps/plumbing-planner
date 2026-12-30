import { it, expect } from "vitest";
import { compareGap } from "../../src/triple/near-gap";
import { measure, heightRange } from "../../src/triple/height-range";
import { corners, sources } from "../../src/triple/outlet-box";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
const trial = (id: string) =>
  ([...a, ...b] as Challenge[]).find((q) => q.id === id)!;
const pin = (q: Challenge) =>
  measure(q, heightRange(q).p!, 0, "family").build.cuts[0];
it("keeps both stops, full seating, grade and trial clearances on the B26 exception", () => {
  const q = trial("B26"),
    d = pin(q),
    r = compareGap(q, d, 11)!;
  expect(r.shortfall).toBeCloseTo(0.074096586, 8);
  expect(r.worst.source).toBe("family");
  expect(r.worst.d).toEqual([-1 / 16, 1 / 16, 1 / 16]);
  for (const source of sources)
    for (const x of corners) {
      const v = r.box.at(x, source);
      expect(v.ok).toBe(true);
      expect(v.check.screened).toBe(true);
      expect(v.build.cuts[0]).toBe(d);
      expect(v.exposed).toBeGreaterThanOrEqual(11 / 64);
      expect(v.check.ends[0].toArray()).toEqual([36, 3.9375 - d, 0]);
    }
  const v = r.box.at(r.worst.d, "family");
  const original = measure(
    { ...q, s: { ...q.s, end: v.s.end } },
    v,
    0,
    "family",
    d,
  );
  expect(original.ok).toBe(false);
});
it("leaves the next grid step and A17 open", () => {
  const q = trial("B26"),
    z = trial("A17");
  expect(compareGap(q, pin(q), 12)).toBeNull();
  expect(compareGap(z, pin(z), 11)).toBeNull();
});
it("does not allow fractional ticks or negative gaps", () => {
  const q = trial("B26");
  for (const n of [NaN, -1, 2.5, 16])
    expect(() => compareGap(q, 5.5, n)).toThrow();
});
