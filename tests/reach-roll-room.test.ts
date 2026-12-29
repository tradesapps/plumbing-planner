import { it, expect } from "vitest";
import { rollRoom } from "../src/reach/roll-room";
import { fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";

function job() {
  const s = fresh();
  s.pose = {
    angle: 45,
    trap: 65,
    lead: 1,
    gap: 3.5,
    roll: -18.97515448368597,
    turn: 91.21949755184448,
    tail: 3.923924923367718,
  };
  return s;
}
for (const [i, w] of witnesses.entries())
  it("brackets independent rotations " + i, () => {
    const s = fresh();
    s.pose = {
      ...w,
      angle: w.angle as 45 | 22.5,
      tail: 4,
      lead: w.trap === null ? null : 1,
    };
    for (const [pos, dir] of [
      [0.0625, 1],
      [3, 0.1],
    ]) {
      const ref = replay(w);
      for (const j of rollRoom(s, pos, dir).joints) {
        const key =
          j.part === "first" ? "roll" : j.part === "last" ? "turn" : "trap";
        const measure = (delta: number) => {
          const end = replay({ ...w, [key]: w[key]! + delta });
          const distance = Math.hypot(
            ...[0, 1, 2].map(
              (i) => ref[i] - end[i] + 4 * (ref[i + 3] - end[i + 3]),
            ),
          );
          const chord = Math.hypot(...[3, 4, 5].map((i) => ref[i] - end[i]));
          return { distance, degrees: (360 * Math.asin(chord / 2)) / Math.PI };
        };
        expect(measure(1).distance).toBeCloseTo(j.oneDegree!.distance, 9);
        expect(measure(1).degrees).toBeCloseTo(j.oneDegree!.degrees, 9);
        for (const sign of [-1, 1]) {
          const edge = measure(sign * j.range!);
          expect(edge.distance).toBeLessThanOrEqual(pos + 1e-9);
          expect(edge.degrees).toBeLessThanOrEqual(dir + 1e-9);
          if (j.range === 180) continue;
          const over = measure(sign * (j.range! + 0.0001));
          expect(over.distance > pos || over.degrees > dir).toBe(true);
        }
      }
    }
  });
it("only considers free joints, including the unglued outlet of a fixed connector", () => {
  const s = job();
  expect(rollRoom(s).limiting).toEqual(["trap"]);
  s.locks.pipe = "installed";
  const { joints, limiting } = rollRoom(s, 4, 0.5);
  expect(joints[0].holder).toBe("pipe");
  expect(joints[1].state).toBe("installed");
  expect(joints[2].binding).toBe("direction");
  expect(limiting).toEqual(["last"]);
  s.locks.last = "pin";
  expect(rollRoom(s).limiting).toEqual([]);
  expect(rollRoom(s).joints.every((j) => j.range === undefined)).toBe(true);
});
it("allows any roll for an invariant direction, handles zero and full turns", () => {
  const s = job();
  s.pose.turn = 0;
  expect(rollRoom(s, 100, 0).joints[1].range).toBe(180);
  expect(rollRoom(s, 0, 0).joints.every((j) => j.range === 0)).toBe(true);
  expect(rollRoom(s, 100, 180).limiting).toEqual([]);
  expect(() => rollRoom(s, 0, -1)).toThrow();
  expect(() => rollRoom(s, NaN, 1)).toThrow();
});
