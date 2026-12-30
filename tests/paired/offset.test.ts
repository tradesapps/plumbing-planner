import { expect, it } from "vitest";
import { bodies, support } from "../../src/wall/bodies";
import { Vector3 as V } from "three";
import { openPlan, pack, changePin, unpack } from "../../src/paired/plan";
import { checkAssembly, verifyCuts } from "../../src/paired/verify";
import { branch } from "../../src/paired/assembly";
import { offsetPose } from "../../src/paired/offset";

const select = { A: { x: 24, grade: 0.375 }, B: { x: 30, grade: 0.375 } };
it("recovers the exact blocked site with a real offset, holding terminal axes too", () => {
  const blocked = openPlan("fixed", [], select).chosen,
    fit = openPlan("fixed", [], select, 2).chosen;
  expect(blocked.status).toBe("overlap");
  expect(fit.status).toBe("fit");
  for (const s of ["A", "B"] as const) {
    expect(blocked[s].model.job).toEqual(fit[s].model.job);
    for (const id of ["stub", "arm", "vent", "wall"] as const)
      expect(blocked[s].model.pipe[id]).toEqual(fit[s].model.pipe[id]);
  }
  expect(fit.B.model.pipe).toEqual(blocked.B.model.pipe);
  expect(fit.A.model.pipe.drop.a).toEqual(blocked.A.model.pipe.drop.a);
  expect(fit.main.inlet.a).toEqual(blocked.main.inlet.a);
  expect(fit.main.outlet.z).toEqual(blocked.main.outlet.z);
  expect(fit.main.gap).toBeCloseTo(2.993058815, 8);
  expect(fit.A.model.centers.J.x).toBeCloseTo(34.8211, 4);
  expect(fit.A.hardware.gap).toBeCloseTo(0.5, 10);
  expect(fit.A.model.profile.gap).toBeCloseTo(0.393046922, 8);
  const q = fit.cuts["A.middle"]!;
  expect(q.cut).toBeCloseTo(2, 10);
  expect(q.gap).toBeCloseTo(0.5, 10);
  expect(q.fall).toBeCloseTo(0.375, 9);
  expect(fit.cuts["A.before"]!.gap).toBeCloseTo(fit.cuts["A.branch"].gap, 9);
});
it("independently closes each of the 27 sampled offsets", () => {
  for (const k of [1.75, 2, 2.5]) {
    const p = openPlan("fixed", [], undefined, k);
    expect(p.verified).toHaveLength(9);
    for (const r of p.verified) {
      expect(Object.keys(r.cuts)).toHaveLength(17);
      const q = checkAssembly(r);
      expect(q.ok).toBe(true);
      expect(q.residual).toBeLessThan(1e-10);
      expect(r.A.hardware.gap).toBeGreaterThan(0.24);
      expect(r.main.gap).toBeGreaterThan(2.65);
    }
  }
});
it("preserves B pins across patterns and rejects changing held A geometry", () => {
  const p = changePin(openPlan("fixed", [], select, 2), "B.drop");
  expect(p.verified).toHaveLength(3);
  const q = openPlan("fixed", p.pins, select);
  expect(q.chosen.status).toBe("overlap");
  const b = changePin(p, "A.middle");
  expect(() => openPlan("fixed", b.pins, select)).toThrow(/held/);
  expect(() => openPlan("fixed", b.pins, select, 1.75)).toThrow(/held/);
  expect(unpack(JSON.parse(JSON.stringify(pack(b)))).verified).toHaveLength(1);
  const cuts = structuredClone(p.chosen.cuts);
  cuts["A.middle"]!.a.x += 0.001;
  expect(
    verifyCuts({ ...select, bDiameter: 2.625, cut: 2 }, cuts).errors,
  ).toContain("A first 45");
  expect(() => verifyCuts({ ...select, bDiameter: 2.625 }, cuts)).toThrow();
});
it("draws correctly oriented 45-degree arcs, checking directional support against many surface points", () => {
  const a = branch("A", select.A, 2.625, false, 2);
  const profiles = bodies(a.model).filter(
    (b) => b.type === "bend" && b.feature,
  );
  expect(profiles).toHaveLength(2);
  for (const b of profiles) {
    if (b.type !== "bend") throw Error();
    const m = a.model.offset!;
    const [i, o] =
      b.feature === "turn1"
        ? [m.before, m.middle]
        : [m.middle, a.model.pipe.branch];
    const at = (angle: number) =>
      b.center
        .clone()
        .addScaledVector(b.x, b.R * Math.cos(angle))
        .addScaledVector(b.y, b.R * Math.sin(angle));
    expect(at(0).distanceTo(i.z)).toBeLessThan(1e-10);
    expect(at(Math.PI / 4).distanceTo(o.a)).toBeLessThan(1e-10);
    const n = new V().crossVectors(b.x, b.y);
    for (const ax of [-1, -0.5, 0.25, 1])
      for (const ay of [-1, 0.5, 1]) {
        const d = b.x
          .clone()
          .multiplyScalar(ax)
          .addScaledVector(b.y, ay)
          .addScaledVector(n, 0.2)
          .normalize();
        const limit = support(b, d);
        let seen = -Infinity;
        for (let j = 0; j <= 400; j++) {
          const p = at((j * Math.PI) / 1600);
          const radial = p.clone().sub(b.center).normalize();
          seen = Math.max(
            seen,
            p.dot(d) + b.radius * Math.hypot(radial.dot(d), n.dot(d)),
          );
        }
        expect(limit - seen).toBeGreaterThan(-1e-10);
        expect(limit - seen).toBeLessThan(1e-5);
      }
  }
  expect(() => offsetPose(branch("B", select.B).model, 8.1)).toThrow();
});
