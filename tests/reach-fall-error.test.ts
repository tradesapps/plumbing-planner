import { expect, it } from "vitest";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { fallError } from "../src/reach/fall-error";
import { replay } from "./reach/reference";
for (const angle of [22.5, 45] as const)
  for (const trap of [null, 52])
    it(
      "bounds the entire rectangle and attains both extremes " + [angle, trap],
      () => {
        const s = fresh();
        for (let k = 0; k < 28; k++) {
          const roll = ((k * 73) % 360) - 180,
            turn = ((k * 131) % 360) - 180;
          const first = k % 5 === 0 ? 0 : (k * 47) % 181;
          const second = k % 4 === 0 ? 0 : (k * 31) % 181;
          s.pose = {
            ...s.pose,
            roll,
            turn,
            angle,
            trap,
            lead: trap === null ? null : 1,
          };
          const result = fallError(s, 0.25, first, second);
          const actual = (roll: number, turn: number) => {
            const pose = { ...s.pose, roll, turn };
            const exit = replay(pose)[5];
            const connector =
              (exit + replay({ ...pose, turn: turn + 180 })[5]) /
              (2 * Math.cos((angle * Math.PI) / 180));
            return { exit, connector };
          };
          for (const part of ["connector", "exit"] as const) {
            const v = result[part];
            expect(actual(v.roll, v.turn)[part]).toBeCloseTo(v.z, 11);
            expect(
              Math.abs(((v.roll - roll + 540) % 360) - 180),
            ).toBeLessThanOrEqual(first + 1e-9);
            expect(
              Math.abs(((v.turn - turn + 540) % 360) - 180),
            ).toBeLessThanOrEqual(second + 1e-9);
          }
          let over = 0;
          for (let i = -15; i <= 15; i++)
            for (let j = -15; j <= 15; j++) {
              const m = actual(
                roll + (i * first) / 15,
                turn + (j * second) / 15,
              );
              over = Math.max(
                over,
                m.connector - result.connector.z,
                m.exit - result.exit.z,
              );
            }
          expect(over).toBeLessThan(1e-11);
        }
      },
    );
it("finds an interior vertical rise at the wrapped seam", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, roll: 175, turn: 171 };
  const r = fallError(s, 0.25, 12, 23);
  expect(r.exit).toMatchObject({
    meets: false,
    rate: null,
    margin: null,
    roll: -180,
    turn: -180,
  });
  expect(r.exit.z).toBeCloseTo(1, 12);
});
it("distinguishes nominal, fall, outlet and locks", () => {
  const b = fresh();
  b.pose = { ...b.pose, trap: 0, roll: 0, turn: -17 };
  const s = remember(b, targetAt(b.pose));
  const r = fallError(s, 0.25, 0.5, 0.5, { position: 0.4, direction: 5 });
  expect(r.nominal.exit.rate).toBeCloseTo(0.262234056, 7);
  expect(r.exit.margin).toBeCloseTo(-0.023918219, 7);
  expect(r.exit.meets).toBe(false);
  expect(r.connector.meets).toBe(true);
  expect(r.end?.status).toBe("covered");
  s.locks.pipe = "installed";
  expect(fallError(s, 0.25, 0.5, 0.5)).toMatchObject({ first: 0, second: 0.5 });
  s.locks.last = "pin";
  expect(fallError(s, 0.25, 0.5, 0.5)).toMatchObject({
    first: 0,
    second: 0,
    exit: { meets: true },
  });
  expect(() => fallError(s, 0.25, -1, 0)).toThrow();
  expect(() => fallError(s, 0.25, 1, 181)).toThrow();
});
