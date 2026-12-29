import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { fresh } from "../src/reach/session";
import { clocking, clockSheet } from "../src/reach/clocking";
import { replay, witnesses } from "./reach/reference";
import { cutSheet } from "../src/reach/cuts";

for (const [i, w] of witnesses.entries())
  it(
    "replays downstream clock marks without internal roll conventions " + i,
    () => {
      const s = fresh();
      s.pose = {
        ...w,
        angle: w.angle as 45 | 22.5,
        lead: w.trap === null ? null : 1,
        tail: null,
      };
      const p = s.pose,
        rad = Math.PI / 180;
      const a = clocking(s, "first"),
        b = clocking(s, "last");
      const start =
        p.trap === null
          ? new V(0, 0, -1)
          : new V(Math.cos(p.trap * rad), Math.sin(p.trap * rad), 0);
      function bend(axis: V, reference: V, clock: number) {
        const direction = reference.clone().applyAxisAngle(axis, clock * rad);
        return axis
          .clone()
          .multiplyScalar(Math.cos(w.angle * rad))
          .addScaledVector(direction, Math.sin(w.angle * rad));
      }
      const next = bend(
        start,
        p.trap === null ? new V(1, 0, 0) : new V(0, 0, -1),
        a.clockwise,
      );
      const up = new V()
        .crossVectors(next, new V().crossVectors(start, next))
        .normalize();
      const end = bend(next, up, b.clockwise);
      const e = replay(w);
      expect(end.distanceTo(new V(...e.slice(3)))).toBeLessThan(1e-10);
      expect(a.clockwise).toBeCloseTo(w.roll * (w.trap === null ? -1 : 1), 8);
      expect(b.clockwise).toBeCloseTo(w.turn * (w.trap === null ? 1 : -1), 8);
      for (const c of [a, b]) {
        expect(c.zero.dot(c.inlet)).toBeCloseTo(0, 10);
        expect(c.toward.dot(c.inlet)).toBeCloseTo(0, 10);
        expect(c.right.clone().cross(c.inlet).distanceTo(c.zero)).toBeLessThan(
          1e-10,
        );
      }
    },
  );
it("uses a single instruction at both half-turn representations, exposing locks", () => {
  const s = fresh();
  s.pose.roll = 0;
  s.pose.turn = -180;
  s.locks.pipe = "installed";
  expect(clocking(s, "first")).toMatchObject({
    clockwise: 0,
    state: "installed",
    holder: "pipe",
  });
  expect(clocking(s, "last").turn).toBe("Opposite zero (180°)");
  s.pose.turn = 180;
  expect(clocking(s, "last").turn).toBe("Opposite zero (180°)");
  expect(cutSheet(s)).toContain(clockSheet(s));
  expect(clocking(s, "last").state).toBe("free");
});
