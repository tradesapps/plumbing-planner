import { it, expect } from "vitest";
import { turnOptions } from "../src/reach/turn-options";
import { combinedTurn } from "../src/reach/combined-turn";
import { connectorDemo } from "../src/reach/connector-demo";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { applyConnectorPick } from "../src/reach/connector-search";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("offers both the smallest checked adjustment and more angular room without recutting", () => {
  const s = connectorDemo(),
    report = combinedTurn(s, r, 23.456, -75.35, 4.25);
  const a = turnOptions(report)!;
  expect(a.room).toBeCloseTo(0.27335, 4);
  expect(a.delta).toBeLessThan(a.centerDelta);
  for (const turn of [a.near, a.center]) {
    const next = applyConnectorPick(s, r, {
      mode: "new",
      cut: 4.25,
      roll: 23.456,
      turn,
    });
    expect(next.pose.gap).toBe(2.75);
    expect(next.locks).toEqual(s.locks);
    expect(next.outlet).toEqual(s.outlet);
  }
  expect(
    turnOptions(combinedTurn(s, r, 23.456, -75.35, 4.25, 0)),
  ).toBeUndefined();
});
it("joins both dial ends when choosing the middle of a checked turn interval", () => {
  const x = fresh();
  x.pose = { ...x.pose, angle: 22.5, turn: 179.75, roll: 179.99 };
  const s = remember(x, targetAt(x.pose));
  const req = { ...r, firstError: 0.1 };
  const report = combinedTurn(s, req, x.pose.roll, -179.99);
  const obj = turnOptions(report)!;
  expect(obj.width).toBeCloseTo(
    report.intervals.reduce((sum, [a, b]) => sum + b - a, 0),
    6,
  );
  expect(obj.center).toBeCloseTo(179.75, 1);
  expect(obj.near).toBe(-179.99);
  const next = applyConnectorPick(s, req, {
    mode: "existing",
    roll: x.pose.roll,
    turn: obj.center,
  });
  expect(next.pose.gap).toBe(x.pose.gap);
});
