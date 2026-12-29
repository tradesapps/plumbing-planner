import { expect, it } from "vitest";
import { threeRanges } from "../src/reach/three-ranges";
import { threeCuts, threeCutsAt, useThreeCuts } from "../src/reach/three-cuts";
import { fresh } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { type Pose } from "../src/reach/model";
import { replay } from "./reach/reference";
import sample from "../examples/three-ranges.json";
function target(p: Pose) {
  const t = replay(p),
    a = (p.trap! * Math.PI) / 180;
  t[0] += (p.lead! - 1) * Math.cos(a);
  t[1] += (p.lead! - 1) * Math.sin(a);
  for (let j = 0; j < 3; j++) t[j] += p.tail! * t[j + 3];
  return targetFrom(t);
}
function job(angle: 45 | 22.5 = 45) {
  const s = fresh();
  s.pose = { ...s.pose, angle, trap: 0, lead: 1, tail: 2 };
  return s;
}
it("finds the planted fit between entirely empty samples", () => {
  const t = targetFrom(sample.commands[1].target!),
    s = job();
  expect(threeCuts(s, t).choices.length).toBe(0);
  const r = threeRanges(s, t);
  expect(r.intervals).toHaveLength(1);
  const x = r.intervals[0];
  expect(x.includeFrom).toBe(false);
  expect(x.includeTo).toBe(true);
  expect(x.from).toBeCloseTo(23.133039382, 7);
  expect(x.to).toBeCloseTo(23.471679451, 7);
  const a = useThreeCuts(s, t, 23.456, "lead");
  expect(a.pose.gap).toBeCloseTo(0.1, 8);
  const held = threeRanges(a, t);
  expect(held.intervals.map((x) => [x.from, x.to])).toEqual([[23.456, 23.456]]);
});
for (const angle of [45, 22.5] as const)
  it(
    "covers independent plants and agrees with dense probes at " + angle,
    () => {
      const s = job(angle);
      let count = 0,
        checks = 0;
      for (let i = 0; i < 400; i++) {
        const p = {
          ...s.pose,
          trap: ((i * 23.4567) % 360) - 180,
          lead: 0.1 + ((i * 7.51) % 35),
          tail: 0.12 + ((i * 3.43) % 35),
          roll: ((i * 67.89) % 360) - 180,
          turn: (i % 2 ? 1 : -1) * (1 + ((i * 49.765) % 178)),
          gap: 0.01 + ((i * 2.41) % 11.98),
        };
        const t = target(p),
          r = threeRanges(s, t);
        const contains = (a: number) =>
          r.intervals.some((x) => x.from <= a && x.to >= a);
        if (!contains(p.trap)) throw Error(JSON.stringify({ p, r }));
        for (const x of r.intervals) {
          const check = target(x.witness.pose);
          if (
            check.axis.distanceTo(t.axis) > 2e-8 ||
            check.point.distanceTo(t.point) > 1e-7
          )
            throw Error("failed replay");
          count++;
        }
        if (i % 10 === 0)
          for (let k = 0; k < 1440; k++) {
            const a = -179.981 + k * 0.25;
            if ((threeCutsAt(s, t, a).status === "found") !== contains(a))
              throw Error(JSON.stringify({ p, a, r }));
            checks++;
          }
      }
      console.log({ angle, count, checks });
    },
    20000,
  );
it("keeps special axes separate", () => {
  const s = job();
  for (const turn of [180, 0])
    for (const roll of [0, 90, 17]) {
      const t = target({ ...s.pose, turn, roll, trap: 56.5 });
      expect(threeRanges(s, t).trades[0].heading).toBeCloseTo(56.5);
    }
});
