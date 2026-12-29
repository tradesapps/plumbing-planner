import { it, expect } from "vitest";
import original from "../examples/lab-pair.json";
import { labPair } from "../src/reach/lab-pair";
import { shiftedPair, shiftQuery } from "../src/reach/moved-pair";
import { placeOutlet } from "../src/reach/outlet-proposal";
const raw = JSON.stringify(original.start),
  a = labPair(raw, original.commands[0], 1);
it("exports A only as long as the shift is a preview", () => {
  for (const [dy, expected] of [
    [-0.32, 5.75],
    [-0.33, 5.734375],
  ]) {
    const shift = [-1.25, dy, 0.12];
    const preview = shiftedPair(a, shift);
    expect(preview.steps).toEqual(a.steps);
    expect(preview.accepted).toEqual(a.accepted);
    expect(preview.plan!.outlets[1]).toBe(expected);
    expect(preview.plan!.sameOutlet).toBe(expected === 5.75);
    const b = shiftedPair(a, shift, true, raw);
    expect(b.step).toBe(2);
    expect(b.accepted).toEqual(preview.plan!.states[1]);
    expect(b.steps.commands.reduce(placeOutlet, b.steps.start)).toEqual(
      b.accepted,
    );
    expect(shiftQuery(a, shift).commands[1]).toMatchObject({
      type: "retarget",
      shift,
    });
    expect(b.steps.commands[1].point).toEqual(
      original.start.outlet.slice(0, 3).map((v, i) => v + shift[i]),
    );
    expect(shiftedPair(labPair(raw, a.limits, 1), shift, true).steps).toEqual(
      b.steps,
    );
  }
});
it("leaves A available when B fails and protects the source", () => {
  const miss = shiftedPair(a, [0.25, 0, 0]);
  expect(miss.plan).toBeNull();
  expect(miss.accepted).toEqual(a.accepted);
  expect(miss.steps).toEqual(a.steps);
  expect(() => shiftedPair(a, [0.25, 0, 0], true)).toThrow();
  expect(() => shiftedPair(a, [-1.25, -0.32, 0.12], true, null)).toThrow(
    /changed/,
  );
});

import { ghostPose } from "../src/reach/miss-view";
import { build } from "../src/reach/model";
it("shows the nominal closest position without creating an accepted command", () => {
  const miss = shiftedPair(a, [0.25, 0, 0]);
  for (const choice of [miss.minimum.kept!, miss.minimum.best!]) {
    const pose = ghostPose(a.accepted.pose, choice);
    const point = build(pose).point.toArray();
    expect(pose.gap).toBe(a.accepted.pose.gap);
    expect(
      Math.hypot(...point.map((x, i) => x - miss.ends[1].point[i])),
    ).toBeLessThanOrEqual(choice.radius);
    expect(choice.radius).toBeGreaterThan(a.limits.tolerance);
  }
  expect(miss.steps.commands).toHaveLength(1);
  expect(miss.plan).toBeNull();
});
