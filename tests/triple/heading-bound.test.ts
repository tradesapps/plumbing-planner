import { it, expect } from "vitest";
import { headingBound } from "../../src/triple/heading-bound";
import { heightRange, measure } from "../../src/triple/height-range";
import { anchoredFour } from "../../src/triple/anchored-four";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
const site = (id: string) =>
  ([...a, ...b] as Challenge[]).find((q) => q.id === id)!;
const pin = (q: Challenge) =>
  measure(q, heightRange(q).p!, 0, "family").build.cuts[0];
it("bounds all later turns even for the individual high and far A17 reading", () => {
  const q = site("A17");
  const bound = headingBound(q, pin(q))!;
  expect(bound.excluded).toBe(true);
  expect(bound.branches).toBe(1);
  expect(bound.cap).toBe(7);
  expect(bound.gap).toBeGreaterThan(0.0085);
  expect(bound.reach).toBeLessThan(0.0042);
});
it("keeps a different cut, another outlet direction and a missing gate separate", () => {
  const q = site("A17"),
    d = pin(q);
  const next = anchoredFour(q).box!;
  expect(next.at([0, 1 / 16, 1 / 16], "family").ok).toBe(true);
  expect(headingBound(q, next.fixed)?.excluded).toBeFalsy();
  expect(headingBound({ ...q, gate: null }, d)).toBeNull();
  expect(
    headingBound(
      { ...q, s: { ...q.s, end: { ...q.s.end, grade: 0.3125 } } },
      d,
    ),
  ).toBeNull();
});
it("does not close B26", () => {
  const q = site("B26");
  expect(headingBound(q, pin(q))).toBeNull();
});
