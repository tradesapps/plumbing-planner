import { it, expect } from "vitest";
import { fresh } from "../src/reach/session";
import { wrapSheet } from "../src/reach/wrap-sheet";
function marks(svg: string) {
  const starts = [...svg.matchAll(/<rect x="([^"]+)"/g)].map((a) =>
    Number(a[1]),
  );
  return [...svg.matchAll(/<path d="M([^ ]+) [0-9]+v90"/g)].map(
    (a, i) => (Number(a[1]) - starts[i]) / 100,
  );
}
it("plots the two seam distances at 100 units per inch", () => {
  const s = fresh();
  s.pose = { ...s.pose, lead: 1, trap: 65, roll: 90, turn: 90 };
  const svg = wrapSheet(s, 7.5, 8);
  expect(svg).toContain('width="10in" height="7in" viewBox="0 0 1000 700"');
  expect(svg).toContain("M754 59h200");
  const [first, last] = marks(svg);
  expect(first).toBeCloseTo(1.875, 10);
  expect(last).toBeCloseTo(6, 10);
  expect(marks(wrapSheet(s))[0]).toBeCloseTo((2.375 * Math.PI) / 4, 10);
});
it("shows zero and half-turn, holds and hidden marks", () => {
  const s = fresh();
  s.pose = { ...s.pose, lead: 1, roll: 0, turn: -180, gap: 0 };
  s.locks.first = "installed";
  s.locks.last = "pin";
  const svg = wrapSheet(s, 7, 7.5);
  expect(marks(svg)).toEqual([0, 3.75]);
  expect(svg).toContain("Hidden when seated");
  expect(svg).toContain("Held by first (installed)");
  expect(svg).toContain("Held by last (pin)");
});
it("omits absent inlets and refuses to shrink a wide strip", () => {
  const s = fresh();
  expect(marks(wrapSheet(s))).toHaveLength(1);
  expect(() => wrapSheet(s, 7.5, 9.51)).toThrow(/9.5/);
  expect(() => wrapSheet(s, 7.5, NaN)).toThrow(/circumference/);
});
