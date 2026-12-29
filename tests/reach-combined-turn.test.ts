import { expect, it } from "vitest";
import { combinedTurn } from "../src/reach/combined-turn";
import { connectorDemo } from "../src/reach/connector-demo";
import { applyConnectorPick } from "../src/reach/connector-search";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("keeps 4¼ and recovers the second turn", () => {
  const s = connectorDemo();
  const answer = combinedTurn(s, r, 23.456, -75.35, 4.25);
  expect(answer.best?.delta).toBeCloseTo(0.06656, 4);
  expect(answer.intervals).toHaveLength(1);
  expect(answer.pending).toHaveLength(2);
  expect(answer.best?.checks).toHaveLength(2);
  const saved = applyConnectorPick(s, r, answer.best!, "first");
  expect(saved.pose.gap).toBe(2.75);
  expect(saved.locks.first).toBe("pin");
  expect(saved.locks.pipe).toBe("free");
  expect(saved.outlet).toEqual(s.outlet);
  const miss = combinedTurn(s, { ...r, firstError: 0.5 }, 23.456, -75.35, 4.25);
  expect(miss.best).toBeUndefined();
  expect(miss.possible).toEqual([]);
  const goal = replay({ ...saved.pose, turn: -75 });
  for (const [a, b] of answer.intervals) {
    for (const turn of [a, (a + b) / 2, b])
      for (const drift of [-0.4, -0.03, 0, 0.4])
        for (const d of [-0.5, 0, 0.2, 0.5])
          for (const saw of [-r.saw, 0, r.saw]) {
            const out = replay({
              ...saved.pose,
              roll: 23.456 + drift,
              turn: turn + d,
              gap: 2.75 + saw,
            });
            const dist = (j: number) =>
              Math.hypot(...[j, j + 1, j + 2].map((i) => out[i] - goal[i]));
            expect(dist(0)).toBeLessThan(r.limits.position);
            expect((360 * Math.asin(dist(3) / 2)) / Math.PI).toBeLessThan(1);
            expect(-12 * out[5]).toBeGreaterThan(
              0.25 * Math.hypot(out[3], out[4]),
            );
          }
  }
});
it("does not use saw allowance on measured pipe, and respects the installed prefix", () => {
  const s = connectorDemo();
  s.pose = { ...s.pose, roll: 23.456, turn: -75, gap: 2.75 };
  s.locks.pipe = "installed";
  const fixed = combinedTurn(s, r, s.pose.roll, -75.35);
  expect(fixed.saw).toBe(0);
  expect(fixed.first).toBe(0);
  expect(fixed.best?.checks).toHaveLength(1);
  expect(fixed.best?.delta).toBe(0);
  expect(applyConnectorPick(s, r, fixed.best!).locks.pipe).toBe("installed");
  expect(() => combinedTurn(s, r, 23.45, -75)).toThrow();
  expect(() => combinedTurn(s, r, 23.456, -75, 4.25)).toThrow();
  s.locks.last = "installed";
  expect(() => combinedTurn(s, r, 23.456, -75)).toThrow();
});
it("retains a verified point without certifying the untested arc", () => {
  const s = connectorDemo();
  const zero = combinedTurn(s, r, 23.456, -75.35, 4.25, 0);
  expect(zero.status).toBe("budget_exhausted");
  expect(zero.intervals).toEqual([]);
  expect(zero.pending).toEqual(zero.possible);
  const one = combinedTurn(s, r, 23.456, -75.35, 4.25, 1);
  expect(one.intervals).toEqual([[one.best!.turn, one.best!.turn]]);
  expect(one.pending).toHaveLength(1);
  expect(() => combinedTurn(s, r, 23.456, -75, 4.25, -1)).toThrow();
  expect(() => combinedTurn(s, r, 23.456, -75, 4.5)).toThrow();
});
it("checks a 22.5° pair through the second dial seam, ranking by circular change", () => {
  const x = fresh();
  x.pose = { ...x.pose, angle: 22.5, turn: 179.75, roll: 179.99 };
  const s = remember(x, targetAt(x.pose));
  const y = combinedTurn(s, { ...r, firstError: 0.1 }, x.pose.roll, -179.99);
  expect(y.intervals.length).toBeGreaterThanOrEqual(2);
  expect(y.best?.turn).toBe(-179.99);
  expect(y.best?.delta).toBe(0);
  expect(applyConnectorPick(s, r, y.best!).pose.gap).toBe(3);
});
