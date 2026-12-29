import { expect, it } from "vitest";
import { fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
import { axisError, nearestOutlet } from "../src/reach/outlet-cone";
import { previewProposal } from "../src/reach/proposal-file";
import { coneWindows } from "../src/reach/cone-window";
import doc from "../examples/outlet-proposal.json";
const point = [22, 2, -4];
const range = { minCut: 2, maxCut: 10, tolerance: 0.125 };
it("constrains the closest turn to the inside of a direction arc", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, tail: 2, roll: 0 };
  const axis = replay({ ...s.pose, turn: 27 }).slice(3);
  for (const degrees of [0, 0.1]) {
    const r = { ...range, axis, degrees };
    const x = nearestOutlet(s, point, r).fit!;
    expect(axisError(x.axis, r)).toBeCloseTo(degrees, 9);
    expect(x.pose.turn).toBeCloseTo(coneWindows(s, point, r).turns[0][0], 9);
    expect(x.miss).toBeLessThan(0.125);
  }
  expect(
    nearestOutlet(s, point, { ...range, axis: [0, 0, 1], degrees: 1 }).domain
      .failure,
  ).toBe("direction");
  s.locks.last = "installed";
  expect(
    nearestOutlet(s, point, { ...range, axis, degrees: 1 }).domain.failure,
  ).toContain("held");
});
it("recovers the exact position and direction for each pair with no allowance", () => {
  for (const p of witnesses) {
    const s = fresh();
    s.pose = { ...s.pose, ...p, tail: 2, turn: 0 };
    const a = replay(p),
      end = a.slice(0, 3).map((v, i) => v + 3 * a[3 + i]);
    const r = {
      ...range,
      axis: a.slice(3).map((v) => v * 7),
      degrees: 0,
      tolerance: 0,
    };
    const x = nearestOutlet(s, end, r).fit!;
    expect(x.pose.turn).toBeCloseTo(p.turn, 9);
    expect(x.cut).toBeCloseTo(3.75, 9);
    expect(x.miss).toBeLessThan(1e-10);
    expect(coneWindows(s, end, r).turns).toHaveLength(1);
  }
});
it("retains a compatible axis restriction when previewing an imported proposal", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, lead: 1, roll: 0, tail: 2 };
  s.locks.pipe = "pin";
  const axis = replay({ ...s.pose, turn: 27 }).slice(3);
  const cmd = { ...doc.commands[0], axis, degrees: 0 };
  expect(
    previewProposal(s, JSON.stringify({ ...doc, commands: [cmd] })).cmd,
  ).toEqual(cmd);
});
