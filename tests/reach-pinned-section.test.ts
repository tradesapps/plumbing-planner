import { it, expect } from "vitest";
import { apply, fresh } from "../src/reach/session";
import {
  chooseEnvelope,
  heldBearings,
  remainingCircle,
  radialSection,
} from "../src/reach/envelope";
import { replay } from "./reach/reference";

function job(angle: 45 | 22.5, trap: number) {
  const s = apply(fresh(), {
    type: "place",
    change: { angle, trap, lead: 1, gap: 2.75, roll: 41.788, turn: 76.33 },
  });
  return apply(s, { type: "lock", part: "trap", state: "installed" });
}
const distance = (x: number[], y: number[]) =>
  Math.hypot(...x.map((v, i) => v - y[i]));
for (const angle of [45, 22.5] as const) {
  it("mirrors section picks and keeps the installed trap at " + angle, () => {
    for (const heading of [0, 179.99, -179.999, 23.473]) {
      const s = job(angle, heading);
      const target = replay(s.pose).slice(0, 3);
      const mirrored = replay({
        ...s.pose,
        roll: -s.pose.roll,
        turn: -s.pose.turn,
      }).slice(0, 3);
      const pairs = heldBearings(
        s,
        Math.hypot(target[0], target[1]),
        target[2],
      );
      expect(pairs).toHaveLength(2);
      for (const xyz of [target, mirrored])
        expect(pairs.some((v) => distance(xyz, v.point) < 1e-9)).toBe(true);
      for (const row of pairs) {
        expect(row.paths).toBe(2);
        for (const rank of [1, 2]) {
          const selected = chooseEnvelope(s, row.point, rank);
          expect(selected.pose.trap).toBe(heading);
          expect(selected.locks.trap).toBe("installed");
          expect(distance(row.point, replay(selected.pose))).toBeLessThan(1e-9);
        }
      }
      const { top } = radialSection(s.pose, 1.75);
      const [r] = radialSection(s.pose, top).radii!;
      expect(heldBearings(s, r, top)).toHaveLength(1);
      expect(heldBearings(s, r + 0.01, top)).toHaveLength(0);
      expect(heldBearings(s, r, top + 0.01)).toHaveLength(0);
      expect(() => remainingCircle(s)).toThrow();
    }
  });
  it("traces the whole second roll with exact prefix at " + angle, () => {
    const s = apply(job(angle, 179.5), {
      type: "lock",
      part: "first",
      state: "pin",
    });
    const circle = remainingCircle(s);
    expect(() => heldBearings(s, 16, 1)).toThrow();
    for (const t of [-180, -179.87, -90, 0, 17.243, 90, 179.89, 180, 360]) {
      const point = circle.point(t);
      expect(distance(point, replay({ ...s.pose, turn: t }))).toBeLessThan(
        1e-10,
      );
      expect(distance(point, circle.center)).toBeCloseTo(circle.radius, 10);
      expect(
        point.reduce(
          (v, x, i) => v + (x - circle.center[i]) * circle.axis[i],
          0,
        ),
      ).toBeCloseTo(0, 10);
      const selected = chooseEnvelope(s, point, 1);
      expect({ ...selected.pose, turn: s.pose.turn }).toEqual(s.pose);
      expect(distance(point, replay(selected.pose))).toBeLessThan(1e-7);
      expect(selected.locks).toEqual(s.locks);
    }
    expect(() =>
      remainingCircle(apply(s, { type: "lock", part: "last", state: "pin" })),
    ).toThrow();
  });
}
