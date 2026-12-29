import { it, expect } from "vitest";
import { fresh } from "../src/reach/session";
import { coneWindows, coneCuts } from "../src/reach/cone-window";
import { replay, witnesses } from "./reach/reference";
const r = { minCut: 2, maxCut: 10, tolerance: 0.125, minimumFall: 0.25 };
const point = [22, 2, -4];
function example() {
  const s = fresh();
  s.pose = { ...s.pose, roll: 0, trap: 0, tail: 2 };
  s.locks.pipe = "pin";
  return s;
}
function end(p: Parameters<typeof replay>[0], tail: number) {
  const x = replay(p);
  return x.slice(0, 3).map((v, i) => v + tail * x[3 + i]);
}
it("finds a common interior cut with both stock extremes outside", () => {
  const s = example(),
    w = coneWindows(s, point, r);
  const [[a, b]] = w.turns;
  expect(a).toBeCloseTo(25.88387905, 7);
  expect(b).toBeCloseTo(27.25111987, 7);
  for (const turn of [a, (a + b) / 2, b]) {
    const p = coneCuts(s, point, r, turn, w.commonCut!).fit.pose;
    const d = (tail: number) =>
      Math.hypot(...end(p, tail).map((v, i) => v - point[i]));
    expect(d(p.tail!)).toBeLessThanOrEqual(0.125 + 1e-10);
    expect(d(1.25)).toBeGreaterThan(0.125);
    expect(d(9.25)).toBeGreaterThan(0.125);
  }
  expect(() => coneCuts(s, point, r, b + 0.001)).toThrow();
  const cuts = coneCuts(s, point, r, 27, 4.9375);
  expect(cuts.min.cut).toBeCloseTo(4.89505627, 7);
  expect(cuts.max.cut).toBeCloseTo(4.97842671, 7);
  for (const x of [cuts.min, cuts.max])
    expect(
      Math.hypot(...end(x.pose, x.pose.tail!).map((v, i) => v - point[i])),
    ).toBeCloseTo(0.125, 10);
  expect(() => coneCuts(s, point, r, 27, 4.98)).toThrow();
});
it("recovers isolated positions, directions and sub-microdegree arcs by independent replay", () => {
  for (const p of witnesses) {
    const s = example();
    s.pose = { ...s.pose, ...p, turn: 0 };
    const goal = end(p, 4.12345);
    const axis = replay(p).slice(3);
    for (const tolerance of [0, 1e-8]) {
      const q = { minCut: 3, maxCut: 9, tolerance };
      const w = coneWindows(s, goal, q);
      expect(w.turns).toHaveLength(1);
      const [[a, b]] = w.turns;
      expect((a + b) / 2).toBeCloseTo(p.turn, 9);
      if (tolerance) expect(b).toBeGreaterThan(a);
      else expect(a).toBe(b);
      const fit = coneCuts(s, goal, { ...q, axis, degrees: 0 }, p.turn).fit;
      expect(fit.cut).toBeCloseTo(4.87345, 9);
      expect(fit.degrees).toBeLessThan(1e-10);
    }
  }
});
it("keeps a seam point and respects either installed dial reading", () => {
  for (const turn of [-180, 180]) {
    const s = example(),
      goal = end({ ...s.pose, turn }, 2);
    const t = { ...r, tolerance: 0, minCut: 2.75, maxCut: 2.75 };
    expect(coneWindows(s, goal, t).turns).toEqual([
      [-180, -180],
      [180, 180],
    ]);
    s.pose.turn = turn;
    s.locks.tail = "installed";
    expect(coneWindows(s, goal, t).turns).toEqual([[turn, turn]]);
    expect(coneCuts(s, goal, t, turn).fit.pose).toEqual(s.pose);
    expect(() => coneCuts(s, goal, t, -turn)).toThrow();
  }
});
it("intersects a direction limit, grade and fixed physical cut", () => {
  const s = example();
  const axis = replay({ ...s.pose, turn: 27 }).slice(3);
  const x = { ...r, axis, degrees: 0.1, minCut: 4.9375, maxCut: 4.9375 };
  const [[lo, hi]] = coneWindows(s, point, x).turns;
  for (const a of [lo, hi]) {
    const z = coneCuts(s, point, x, a);
    expect(z.fit.degrees).toBeCloseTo(0.1, 9);
    expect(z.min.cut).toBe(z.max.cut);
  }
  expect(coneWindows(s, point, { ...x, axis: [0, 1, 0] }).failure).toBe(
    "direction",
  );
  expect(coneWindows(s, point, { ...x, minimumFall: 1 }).turns).toEqual([]);
  s.locks.last = "pin";
  expect(coneWindows(s, point, x).turns).toEqual([]);
});
it("handles a ball containing the last center and rejects malformed queries", () => {
  const s = example();
  const wide = { ...r, tolerance: 100, minimumFall: undefined };
  expect(coneWindows(s, point, wide).turns).toEqual([[-180, 180]]);
  expect(coneCuts(s, point, wide, 0).max.cut).toBe(10);
  for (const v of [
    { tolerance: -1 },
    { axis: [1, 0, 0] },
    { axis: [0, 0, 0], degrees: 10 },
    { degrees: 0 },
  ])
    expect(() => coneWindows(s, point, { ...r, ...v })).toThrow();
});
