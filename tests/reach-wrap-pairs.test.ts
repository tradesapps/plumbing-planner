import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { fresh } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { wrapPairs } from "../src/reach/wrap-pairs";
import { replay } from "./reach/reference";
import type { Pose } from "../src/reach/model";

function independent(p: Pose) {
  const a = replay(p);
  const axis = new V(...a.slice(3));
  const point = new V(...a.slice(0, 3)).addScaledVector(axis, p.tail ?? 0);
  if (p.trap === null) point.z -= p.lead ?? 0;
  return { point, axis };
}

for (const angle of [22.5, 45] as const)
  for (const trap of [null, 65])
    it("counts independent signed marks for " + angle + " trap " + trap, () => {
      const s = fresh();
      s.pose = {
        ...s.pose,
        lead: 1,
        trap,
        angle,
        roll: 178.6,
        turn: -164.2,
        tail: 3,
      };
      const end = independent(s.pose);
      const r = wrapPairs(s, end, 7.375, 7.46, 16, 0.72, 8);
      let fits = 0;
      // 118 exact ticks (one half-turn), plus a nonintegral wrap with both outer ticks.
      const sign = trap === null ? -1 : 1;
      for (let a = -58; a <= 59; a++)
        for (let b = -60; b <= 60; b++) {
          const replayed = independent({
            ...s.pose,
            roll: (sign * a * 360) / 118,
            turn: (-sign * b * 360) / (16 * 7.46),
          });
          if (
            replayed.point.distanceTo(end.point) <= 0.72 &&
            (replayed.axis.angleTo(end.axis) * 180) / Math.PI <= 8
          )
            fits++;
        }
      expect(r.tested).toBe(118 * 121);
      expect(r.count).toBe(fits);
      expect(fits).toBeGreaterThan(1);
      for (const c of r.choices) {
        const trial = independent({
          ...s.pose,
          roll: (sign * c.first! * 360) / 7.375,
          turn: (-sign * c.second! * 360) / 7.46,
        });
        expect(trial.point.distanceTo(end.point)).toBeCloseTo(c.distance, 9);
        expect((trial.axis.angleTo(end.axis) * 180) / Math.PI).toBeCloseTo(
          c.degrees,
          8,
        );
      }
    });
it("finds the non-nearest dry pair for a 7½ inch wrap", () => {
  const s = fresh();
  s.pose = {
    ...s.pose,
    trap: 65,
    lead: 1,
    roll: -20,
    turn: 31,
    gap: 3.5,
    tail: 3.9375,
  };
  const r = wrapPairs(s, independent(s.pose), 7.5, 7.5, 32);
  expect(r.tested).toBe(57600);
  expect(r.nearest).toMatchObject({
    first: -13 / 32,
    second: -21 / 32,
    fits: false,
  });
  expect(r.nearest.distance).toBeCloseTo(0.08725060939435667, 10);
  expect(r.count).toBe(1);
  expect(r.choices[0]).toMatchObject({
    first: -13 / 32,
    second: -20 / 32,
    fits: true,
  });
  expect(r.choices[0].distance).toBeCloseTo(0.05568373350289, 10);
});
it("holds a missing lead and installed prefix even off-grid", () => {
  const s = fresh();
  s.pose.roll = 11.77;
  const target = targetAt({ ...s.pose, turn: 45 });
  const r = wrapPairs(s, target, 7.5, 7.5, 16, 0, 0);
  expect(r.tested).toBe(120);
  expect(r.choices[0]).toMatchObject({
    first: null,
    second: 0.9375,
    pose: { roll: 11.77, turn: 45 },
  });
  s.pose.lead = 1;
  s.locks.pipe = "installed";
  const next = wrapPairs(
    s,
    targetAt({ ...s.pose, turn: 45 }),
    7.5,
    7.5,
    16,
    0,
    0,
  );
  expect(next.first.held).toBe("pipe");
  expect(next.choices[0].pose.roll).toBe(11.77);
  s.locks.last = "pin";
  const no = wrapPairs(s, target, 7.5, 7.5);
  expect(no.tested).toBe(1);
  expect(no.choices).toHaveLength(0);
});
it("deduplicates an odd number of ticks and enforces the workload bound", () => {
  const s = fresh();
  s.pose.lead = 1;
  s.pose.turn = 180;
  const r = wrapPairs(s, targetAt(s.pose), 7.4375, 7.4375, 16);
  expect(r.tested).toBe(119 * 119);
  expect(Math.abs(r.nearest.second!)).toBe(59 / 16);
  expect(() => wrapPairs(s, targetAt(s.pose), 10, 10, 32)).toThrow(/100,000/);
  expect(() => wrapPairs(s, targetAt(s.pose), 7, 7, 16, -1)).toThrow(/limits/);
});
