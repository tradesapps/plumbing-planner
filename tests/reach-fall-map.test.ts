import { expect, it } from "vitest";
import { fallMap, fallPair, fallRow } from "../src/reach/fall-map";
import { fresh } from "../src/reach/session";
import { replay } from "./reach/reference";
for (const angle of [22.5, 45] as const)
  for (const trap of [null, 65])
    it("independent grade sweep " + angle + " trap " + trap, () => {
      const s = fresh();
      s.pose = { ...s.pose, trap, angle, roll: 135 };
      const cos = Math.cos((angle * Math.PI) / 180);
      for (const minimum of [0, 0.25, 4, 12, 19, 30]) {
        const { range } = fallMap(s, minimum);
        for (let roll = -180; roll <= 180; roll += 3) {
          const valid = (z: number) =>
            -12 * z >= minimum * Math.sqrt(Math.max(0, 1 - z * z)) - 1e-10;
          const z = (turn: number) => replay({ ...s.pose, roll, turn })[5];
          const connector = (z(0) + z(180)) / (2 * cos);
          const passes = valid(connector);
          expect(
            !!range && roll >= range[0] - 1e-9 && roll <= range[1] + 1e-9,
          ).toBe(passes);
          if (!passes) continue;
          const { intervals } = fallRow(s, minimum, roll);
          for (let t = -180; t <= 180; t += 3) {
            const covered = intervals.some(
              ([a, b]) => a <= t + 1e-8 && t <= b + 1e-8,
            );
            if (covered !== valid(z(t)))
              throw Error(JSON.stringify({ minimum, roll, t, intervals }));
          }
        }
        if (range)
          for (const roll of range) {
            const r = fallRow(s, minimum, roll);
            for (const [a, b] of r.intervals)
              for (const t of [a, b])
                expect(fallPair(s, minimum, roll, t).pose.roll).toBe(roll);
          }
      }
    });
it("keeps the isolated trap solution and an off-grid pair", () => {
  const s = fresh();
  s.pose.trap = 65;
  expect(fallMap(s, 12).range).toEqual([0, 0]);
  expect(fallMap(s, 12.001).range).toBeNull();
  expect(fallPair(s, 0.25, 23.456, -115.5).pose.turn).toBe(-115.5);
  expect(() => fallPair(s, 0.25, 23.456, 12)).toThrow(/misses/);
});
it("honors an installed upstream prefix and a downstream pin", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, roll: 124, turn: 0 };
  s.locks.pipe = "installed";
  expect(fallMap(s, 1).range).toBeNull();
  expect(() => fallPair(s, 1, 0, 110)).toThrow(/held/);
  s.pose.roll = 10.11;
  expect(fallMap(s).range).toEqual([10.11, 10.11]);
  s.locks.last = "pin";
  expect(fallMap(s).range).toBeNull();
  s.pose.turn = -100;
  expect(fallRow(s, 0.25, 10.11).intervals).toEqual([[-100, -100]]);
  expect(() => fallPair(s, 0.25, 10.11, -120)).toThrow(/held/);
});
