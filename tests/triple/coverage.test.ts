import { it, expect } from "vitest";
import { Vector3 as V } from "three";
import frozen from "./coverage.json";
import { checkFamily, type Family } from "../../src/triple/audit";
import { coverage } from "../../src/triple/coverage";
it("recovers all 120 forward positive controls before checking their exclusion status", () => {
  expect(new Set(frozen.map((k) => k.seq.join())).size).toBe(30);
  expect(frozen.length).toBe(120);
  for (const { seq, rolls, cuts, terminal } of frozen) {
    const axis = new V(0, -1, 0),
      normal = new V(-1, 0, 0),
      p = new V(36, 3.9375, 0);
    for (const [i, angle] of seq.entries()) {
      const setback = angle === 45 ? 1.5 : angle === 60 ? 1.25 : 0.5;
      p.addScaledVector(axis, cuts[i] + setback);
      normal.applyAxisAngle(axis, (rolls[i] * Math.PI) / 180);
      axis.applyAxisAngle(normal, (angle * Math.PI) / 180);
      p.addScaledVector(axis, setback);
    }
    p.addScaledVector(axis, cuts[cuts.length - 1]);
    expect(
      p.distanceTo(new V(terminal.x, terminal.y, terminal.z)),
    ).toBeLessThan(1e-9);
    expect(
      axis.distanceTo(new V(0, -terminal.grade, 12).normalize()),
    ).toBeLessThan(1e-9);
    expect(checkFamily(seq as Family, "print", terminal, 36).status).toBe(
      "open",
    );
  }
});
it("counts every family exactly once, retaining unverified results", () => {
  const full = coverage(-8.75, "print");
  expect(full.results).toHaveLength(36);
  expect([full.witness, full.excluded, full.open, full.budget]).toEqual([
    15, 19, 2, 0,
  ]);
  expect(
    full.results
      .filter((r) => r.status === "open")
      .every((k) => k.profiles > 0),
  ).toBe(true);
});
it("can exclude a shallow terminal inside this family only, with an interruptible budget", () => {
  for (const source of ["print", "revit324"] as const) {
    const full = coverage(-5, source);
    expect(full.excluded).toBe(36);
    const early = coverage(-5, source, 6);
    expect(early.boxes).toBe(6);
    expect(early.budget).toBeGreaterThan(0);
    expect(early.excluded).toBeLessThan(36);
  }
});
