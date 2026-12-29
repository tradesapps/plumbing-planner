import { it, expect } from "vitest";
import { pipeDatums, cutFrame } from "../src/reach/pipe-datums";
import { fresh } from "../src/reach/session";
import { replay } from "./reach/reference";
import { Vector3 } from "three";
const { locks } = fresh();
it("walks the cut ends independently along the trap axis, bend tangent and outlet axis", () => {
  for (const angle of [22.5, 45] as const)
    for (const trap of [null, 37])
      for (const gap of [0, 3.271]) {
        const p = {
          angle,
          trap,
          lead: 1,
          tail: 5.17,
          roll: 31,
          turn: -42,
          gap,
        };
        const rad = Math.PI / 180,
          f = angle === 45 ? 1.5 : 0.5;
        const u =
          trap === null
            ? new Vector3(0, 0, -1)
            : new Vector3(Math.cos(trap * rad), Math.sin(trap * rad), 0);
        const v = (trap === null ? new Vector3(1, 0, 0) : new Vector3(0, 0, -1))
          .applyAxisAngle(u, p.roll * rad * (trap === null ? -1 : 1))
          .multiplyScalar(Math.sin(angle * rad))
          .addScaledVector(u, Math.cos(angle * rad));
        const lead = pipeDatums(p, locks, "lead");
        const start =
          trap === null
            ? new Vector3()
            : new Vector3(0, 0, 1.75).addScaledVector(u, 6 + 19 / 32);
        expect(lead.cutStart.distanceTo(start)).toBeLessThan(1e-11);
        const leadLength = trap === null ? 1.75 : 2.5;
        expect(lead.length).toBe(leadLength);
        const stop = start.clone().addScaledVector(u, leadLength);
        expect(lead.cutEnd.distanceTo(stop)).toBeLessThan(1e-11);
        const link = pipeDatums(p, locks, "pipe");
        const a = stop.addScaledVector(u, f).addScaledVector(v, f);
        expect(link.cutStart.distanceTo(a)).toBeLessThan(1e-11);
        expect(
          link.start.distanceTo(a.clone().addScaledVector(v, 0.75)),
        ).toBeLessThan(1e-11);
        expect(
          link.end.distanceTo(a.clone().addScaledVector(v, gap + 0.75)),
        ).toBeLessThan(1e-11);
        expect(
          link.cutEnd.distanceTo(a.addScaledVector(v, gap + 1.5)),
        ).toBeLessThan(1e-11);
        const out = pipeDatums(p, locks, "tail");
        const result = replay(p),
          face = new Vector3(...result.slice(0, 3)),
          exit = new Vector3(...result.slice(3));
        if (trap === null) face.add(u);
        expect(
          out.cutStart.distanceTo(face.clone().addScaledVector(exit, -0.75)),
        ).toBeLessThan(1e-11);
        expect(
          out.cutEnd.distanceTo(face.clone().addScaledVector(exit, 5.17)),
        ).toBeLessThan(1e-11);
        expect(out.length).toBe(5.92);
      }
});
it("shows effective installation through a later part and rejects absent pipes", () => {
  const { pose, locks } = fresh();
  locks.first = "pin";
  locks.pipe = "installed";
  expect(pipeDatums({ ...pose, trap: 0 }, locks, "lead").heldBy).toBe("pipe");
  for (const part of ["lead", "tail"] as const)
    expect(() => pipeDatums(pose, locks, part)).toThrow(/no such/);
});
it("looks squarely across each cut even on a vertical run", () => {
  for (const trap of [0, 41, null])
    for (const turn of [0, 90, 179.5]) {
      const pose = { ...fresh().pose, trap, lead: 1, tail: 36, turn };
      for (const part of ["lead", "tail", "pipe"] as const) {
        const d = pipeDatums(pose, locks, part);
        const { sight, center, span } = cutFrame(d);
        expect(sight.dot(d.axis)).toBeCloseTo(0, 12);
        expect(sight.length()).toBeCloseTo(1, 12);
        expect(center.distanceTo(d.cutEnd)).toBeCloseTo(d.length / 2, 11);
        expect(span).toBeGreaterThan(Math.hypot(d.length, 2.375));
        const projected = d.cutEnd
          .clone()
          .sub(d.cutStart)
          .projectOnPlane(sight);
        expect(projected.length()).toBeCloseTo(d.length, 11);
      }
    }
});
