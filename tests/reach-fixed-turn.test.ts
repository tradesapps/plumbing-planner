import { it, expect } from "vitest";
import { fixedTurn, tryFixedTurn } from "../src/reach/fixed-turn";
import {
  gridExample,
  measuredFirst,
  exampleLimits,
  gridStudy,
} from "../src/reach/grid-example";
import { fresh, remember, apply, adopt, read } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const { minimum, limits, second } = exampleLimits;
it("recovers between ticks and retains the installed first and the original end", () => {
  const s = measuredFirst(gridExample(), 17.75);
  expect(gridStudy(s).rows).toHaveLength(0);
  const r = fixedTurn(s, minimum, limits, second);
  expect(r.choices).toHaveLength(1);
  const { turn } = r.choices[0];
  expect(turn).toBeCloseTo(-40.031798, 6);
  const fit = tryFixedTurn(s, minimum, limits, second, turn);
  const saved = read(JSON.stringify(adopt(s, fit.pose)));
  expect(saved.pose).toEqual({ ...s.pose, turn });
  expect(saved.outlet).toEqual(s.outlet);
  expect(saved.locks.first).toBe("installed");
  const target = replay(gridExample().pose);
  const passes = (x: number) => {
    const [x1, y1, z1, u, v, w] = replay({ ...s.pose, turn: x });
    return (
      Math.hypot(x1 - target[0], y1 - target[1], z1 - target[2]) <=
        limits.position + 1e-10 &&
      u * target[3] + v * target[4] + w * target[5] >=
        Math.cos((limits.direction * Math.PI) / 180) - 1e-10 &&
      (-12 * w) / Math.hypot(u, v) >= minimum
    );
  };
  for (const [lo, hi] of r.intervals) {
    for (const x of [lo, turn, hi])
      for (let i = -50; i <= 50; i++) expect(passes(x + i / 100)).toBe(true);
    expect(passes(lo - 0.50001)).toBe(false);
    expect(passes(hi + 0.50001)).toBe(false);
    for (const x of [lo - 0.00001, hi + 0.00001, NaN, -39, -42])
      expect(() => tryFixedTurn(s, minimum, limits, second, x)).toThrow();
  }
});
for (const angle of [22.5, 45] as const)
  it("joins the dial seam before allowing for error " + angle, () => {
    const s = fresh();
    s.pose = { ...s.pose, trap: 0, angle, roll: 0, turn: 180 };
    s.locks.first = "pin";
    const b = remember(s, targetAt(s.pose));
    const limits = { position: 1, direction: 10 };
    const r = fixedTurn(b, 0.25, limits, 1);
    expect(r.intervals).toHaveLength(2);
    expect(r.intervals[0][0]).toBe(-180);
    expect(r.intervals[1][1]).toBe(180);
    for (const t of [180, -180, 179.9, -179.9])
      expect(tryFixedTurn(b, 0.25, limits, 1, t).pose.turn).toBe(t);
    const wide = { position: 100, direction: 180 };
    expect(fixedTurn(b, 0, wide, 180).intervals).toEqual([[-180, 180]]);
    expect(fixedTurn(b, 0.25, limits, 180).intervals).toEqual([]);
  });
it("rejects stale lock states, invalid requests and incompatible grade", () => {
  const a = gridExample(),
    s = measuredFirst(a, 17.75);
  const t = apply(s, { type: "lock", part: "last", state: "pin" });
  for (const x of [a, t])
    expect(() => tryFixedTurn(x, minimum, limits, second, -40)).toThrow();
  for (const e of [NaN, -0.1, 181])
    expect(() => fixedTurn(s, 0.25, limits, e)).toThrow();
  expect(
    fixedTurn(measuredFirst(a, 100), minimum, limits, second).intervals,
  ).toEqual([]);
});
