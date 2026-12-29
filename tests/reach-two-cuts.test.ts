import { it, expect } from "vitest";
import { fresh, read } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
import { nearestTwo } from "../src/reach/two-cuts";
import { twoSlice, twoWindows } from "../src/reach/two-windows";
import ex from "../examples/two-cuts.json";
const r = ex.commands[0],
  s = read(JSON.stringify(ex.start));
const plain = {
  minConnector: 1.5,
  maxConnector: 13.5,
  minCut: 1,
  maxCut: 11,
  tolerance: 0,
};
function measure(p: Parameters<typeof replay>[0], tail: number) {
  const x = replay(p);
  return x.slice(0, 3).map((v, i) => v + x[i + 3] * tail);
}
const distance = (a: number[], b: number[]) =>
  Math.hypot(...a.map((v, i) => v - b[i]));
it("needs both changes and reproduces the suggested alternate pair", () => {
  const x = nearestTwo(s, r.point, r);
  expect(x.keepConnector!.miss).toBeCloseTo(2 * Math.sin(Math.PI / 8), 10);
  expect(x.keepOutlet!.miss).toBeCloseTo(3 * Math.sin(Math.PI / 8), 10);
  expect(x.fit!.miss).toBeLessThan(1e-11);
  expect(x.fit!.connector).toBeCloseTo(4.5, 10);
  expect(x.fit!.outlet).toBeCloseTo(5.75, 10);
  const y = twoSlice(s, r.point, r, 61, 4.5, 5.75);
  expect(y.fit.miss).toBeCloseTo(0.04174375696, 10);
  expect(y.fit.degrees).toBeCloseTo(0.38267929, 5);
  expect(() =>
    twoSlice(s, r.point, r, 61, y.connector[0], y.outlet[0]),
  ).toThrow();
  expect(() => twoSlice(s, r.point, r, 61, y.connector[1] + 1e-5)).toThrow();
});
it("recovers isolated, previously unseen off-grid lengths at both bend angles", () => {
  let largest = 0;
  for (const [i, p] of witnesses.entries())
    for (let j = 0; j < 16; j++) {
      const state = fresh();
      state.pose = { ...state.pose, ...p, gap: 3, turn: 0, tail: 1 };
      state.locks.first = "installed";
      const truth = {
        ...p,
        turn: -165.37 + 19.713 * j + i * 0.082,
        gap: 0.1439 + 0.695 * j,
      };
      const length = 1.013 + 0.135 * i + 0.172 * j;
      const target = measure(truth, length);
      const x = nearestTwo(state, target, plain);
      expect(x.fit!.pose.gap).toBeCloseTo(truth.gap, 9);
      expect(x.fit!.pose.tail).toBeCloseTo(length, 9);
      const w = twoWindows(state, target, plain);
      expect(w.turns).toHaveLength(1);
      const [[a, b]] = w.turns;
      expect(a).toBe(b);
      expect(a).toBeCloseTo(truth.turn, 8);
      const slice = twoSlice(state, target, plain, a);
      const achieved = measure(slice.fit.pose, slice.fit.pose.tail!);
      largest = Math.max(largest, distance(achieved, target));
    }
  console.log("Independent 192-point maximum miss", largest);
  expect(largest).toBeLessThan(1e-9);
});
it("checks the shared cuts at each roll and conditional intervals by independent replay", () => {
  let tested = 0;
  for (const p of witnesses) {
    const state = fresh();
    state.pose = { ...state.pose, ...p, tail: 3.125 };
    const target = measure(p, 3.125);
    for (const bounds of [
      {},
      { minConnector: p.gap + 1.5 },
      { maxConnector: p.gap + 1.5 },
      { minCut: 3.875 },
      { maxCut: 3.875 },
      {
        minCut: 3.875,
        maxCut: 3.875,
        minConnector: p.gap + 1.5,
        maxConnector: p.gap + 1.5,
      },
    ]) {
      const q = { ...plain, tolerance: 0.125, ...bounds };
      const w = twoWindows(state, target, q);
      expect(w.turns.length).toBeGreaterThan(0);
      for (const [lo, hi] of w.turns) {
        for (const turn of [lo, hi, (lo + hi) / 2]) {
          const check = (c: number, l: number) =>
            distance(target, measure({ ...p, turn, gap: c - 1.5 }, l - 0.75));
          expect(
            check(w.common!.connector, w.common!.outlet),
          ).toBeLessThanOrEqual(0.125 + 1e-9);
          const slice = twoSlice(state, target, q, turn);
          for (const connector of slice.connector) {
            const trial = twoSlice(state, target, q, turn, connector);
            for (const length of trial.outlet) {
              expect(check(connector, length)).toBeLessThanOrEqual(
                0.125 + 1e-9,
              );
              tested++;
            }
          }
        }
      }
    }
  }
  console.log("Conditional end checks", tested);
});
it("reduces the domain for pins, grade, seam and impossible stock", () => {
  const x = structuredClone(s);
  x.locks.pipe = "pin";
  expect(twoWindows(x, r.point, r).turns).toEqual([]);
  expect(nearestTwo(x, r.point, r).fit!.connector).toBe(2.5);
  expect(nearestTwo(x, r.point, { ...r, minConnector: 4 }).failure).toMatch(
    /held/,
  );
  x.locks.tail = "installed";
  const p = measure(x.pose, 2);
  expect(nearestTwo(x, p, plain).fit!.pose).toEqual(x.pose);
  expect(nearestTwo(x, p, { ...plain, minimumFall: 0.25 }).failure).toBe(
    "outlet fall",
  );
  const seam = measure({ ...s.pose, turn: 180 }, 4);
  expect(twoWindows(s, seam, plain).turns).toEqual([
    [-180, -180],
    [180, 180],
  ]);
  expect(() => nearestTwo(x, p, { ...plain, minConnector: 0 })).toThrow();
  expect(
    twoWindows(x, p, { ...plain, axis: [0, 0, 1], degrees: 1 }).turns,
  ).toEqual([]);
});
