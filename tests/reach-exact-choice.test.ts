import { expect, it } from "vitest";
import { labPair } from "../src/reach/lab-pair";
import { moveAfterA, acceptMoved } from "../src/reach/retarget";
import { shiftedPair, shiftQuery } from "../src/reach/moved-pair";
import { nearestMark } from "../src/reach/nearest-mark";
import { placeOutlet } from "../src/reach/outlet-proposal";
import original from "../examples/lab-pair.json";
const a = labPair(JSON.stringify(original.start), original.commands[0], 1);
const shift = [-1.25, -0.33, 0.12];
it("replays distinct cuts that fit exactly the same request", () => {
  for (const cut of [5.734375, 5.7421875]) {
    const trial = shiftedPair(a, shift, false, a.source, cut);
    expect(trial.plan!.outlets[1]).toBe(cut);
    expect(trial.steps).toEqual(a.steps);
    const next = shiftedPair(a, shift, true, a.source, cut);
    expect(next.steps.commands[1].cut).toBe(cut);
    expect(next.accepted.pose.tail).toBe(cut - 0.75);
    expect(shiftQuery(a, shift, cut).commands[1]).toMatchObject({
      requestedCut: cut,
    });
    expect(next.steps.commands.reduce(placeOutlet, next.steps.start)).toEqual(
      next.accepted,
    );
  }
});
it("refuses to substitute a cut, alter the lab source or accept a mismatched replay", () => {
  expect(shiftedPair(a, shift, false, a.source, 5.75).plan).toBeNull();
  expect(() => shiftedPair(a, shift, true, a.source, 5.75)).toThrow();
  expect(() => moveAfterA(a, shift, NaN)).toThrow();
  const t = moveAfterA(a, shift, 5.734375);
  expect(() => acceptMoved(a, t, null)).toThrow(/changed/);
  expect(() =>
    acceptMoved(a, { ...t, requestedCut: 5.7421875 }, a.source),
  ).toThrow(/changed/);
});
it("preserves the full precision marked correction through shifted replay", () => {
  for (const d of [16, 32, 64, 128]) {
    const b = nearestMark(a.accepted, a.limits, [0.25, 0, 0], d).best!;
    const next = shiftedPair(a, b.shift, true, a.source, b.plan.outlet);
    expect(next.accepted).toEqual(b.plan.state);
    expect(next.steps.commands[1]).toEqual(b.plan.replay.commands[0]);
  }
});
