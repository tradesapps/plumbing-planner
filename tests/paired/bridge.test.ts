import { expect, it } from "vitest";
import {
  linkStations,
  exampleLink,
  centeredGrade,
  requiredDrop,
} from "../../src/paired/bridge";
import {
  examples,
  settings,
  select,
  solve,
  serialize,
  restore,
  pinInTrial,
} from "../../src/paired/trial";
import { holds, branch } from "../../src/paired/assembly";
import { minGrade } from "../../src/study/site";
const input = {
  ...settings,
  site: examples.bridge.site,
  policy: "roomier" as const,
  pins: [exampleLink()],
  useLink: true,
};
it("reverses the direct 601 geometry without known grades", () => {
  const w = linkStations(input.pins)!;
  expect(w.A).toBeCloseTo(36.61364185374477, 10);
  expect(w.B).toBeCloseTo(46.445311999131505, 10);
  for (const side of ["A", "B"] as const) {
    const x = input.site[side].x;
    for (const g of [minGrade, 0.36, 0.375, 0.41, 0.48, 0.5]) {
      const p = branch(side, { x, grade: g }, 2.625, false, 0, x);
      const target = p.model.centers.J.x;
      expect(requiredDrop(target, g)).toBeCloseTo(x, 10);
      if (g !== minGrade && g !== 0.5)
        expect(centeredGrade(target, x)).toBeCloseTo(g, 10);
    }
  }
  expect(centeredGrade(37, 26)).toBeNull();
});
it("recovers a standard route and keeps two exact ends when samples only gave an exception", () => {
  const old = solve({ ...input, useLink: false });
  expect(old.query.fit).toHaveLength(0);
  expect(select(old)!.choice.clearance).toBeCloseTo(-0.0086284084, 8);
  const t = solve(input);
  const q = select(t)!;
  expect(q.choice.A.grade).toBeCloseTo(0.46772684, 7);
  expect(q.choice.B.grade).toBeCloseTo(0.39512477, 7);
  expect(q.choice.clearance).toBeCloseTo(0.001000117, 8);
  expect(holds(q.r, input.pins)).toBe(true);
  expect(restore(JSON.parse(JSON.stringify(serialize(t)))).t.entries).toEqual(
    t.entries,
  );
  const withArm = pinInTrial(t, 0, "A.arm");
  expect(holds(select(withArm)!.r, withArm.s.pins)).toBe(true);
});
it("recovers a physical pass while preserving the missing allowance", () => {
  const edge = { ...input, site: examples.edgeLink.site };
  expect(solve({ ...edge, useLink: false }).entries).toHaveLength(0);
  const t = solve(edge);
  expect(t.query.fit).toHaveLength(0);
  expect(select(t)!.choice.status).toBe("reserve");
  expect(select(t)!.choice.clearance).toBeCloseTo(-0.06154704648, 8);
  expect(solve({ ...edge, budget: 0 }).query.cutoff).toBe(true);
});
it("keeps the measured direction and all coordinates of the link", () => {
  const bad = exampleLink();
  bad.a.z += 0.001;
  expect(solve({ ...input, pins: [bad] }).entries.length).toBe(0);
  const fixed = solve({
    ...input,
    site: { ...input.site, vents: { A: 0.44, B: null } },
  });
  expect(fixed.query.fit).toHaveLength(0);
  expect(fixed.entries.every((q) => q.A.grade === 0.44)).toBe(true);
  expect(solve({ ...input, pins: [] }).entries).toEqual(
    solve({ ...input, pins: [], useLink: false }).entries,
  );
});
