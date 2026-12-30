import { it, expect } from "vitest";
import { doubleExample } from "../../src/paired/double";
import {
  settings,
  examples,
  select,
  solve,
  pinInTrial,
  serialize,
  restore,
} from "../../src/paired/trial";
import { verifyCuts } from "../../src/paired/verify";
import { holds } from "../../src/paired/assembly";

const site = { ...examples.fourth.site, vents: { A: 0.39, B: 0.42 } };
const input = {
  ...settings,
  policy: "both" as const,
  useLink: true,
  site,
  pins: [doubleExample()],
};
it("rules out every pattern with a direct leg yet reconstructs a fourth on identical inputs", () => {
  const first = solve({ ...input, policy: "roomier" });
  expect(first.link?.excluded).toBe(true);
  expect(first.entries.length).toBe(0);
  const fourth = solve(input),
    q = select(fourth)!;
  expect(fourth.link).toEqual(first.link);
  expect(q.r.status).toBe("fit");
  expect(q.c.errors).toEqual([]);
  expect(Object.keys(q.r.cuts)).toHaveLength(19);
  expect(q.choice.cut).toBeCloseTo(2.25, 9);
  expect(q.choice.secondCut).toBeCloseTo(3.625, 9);
  expect(q.choice.clearance).toBeGreaterThan(0.022);
  expect(q.choice.gap).toBeGreaterThan(0.66);
  expect(holds(q.r, input.pins)).toBe(true);
  expect(
    select(solve({ ...input, site: examples.fourth.site }))!.r.status,
  ).toBe("fit");
});
it("checks both elbow chains and rejects stale saved evidence", () => {
  const t = solve(input);
  const saved = JSON.parse(JSON.stringify(serialize(t)));
  expect(restore(saved).t.entries).toEqual(t.entries);
  const q = saved.selected;
  const trial = {
    A: q.A,
    B: q.B,
    bDiameter: 2.625,
    dualCuts: { A: q.cut, B: q.secondCut },
  };
  for (const key of ["A.middle", "B.middle"]) {
    const c = structuredClone(saved.ends);
    c[key].a.y += 0.01;
    expect(verifyCuts(trial, c).ok).toBe(false);
  }
  saved.selected.secondCut += 0.01;
  expect(() => restore(saved)).toThrow();
  const changed = JSON.parse(JSON.stringify(serialize(t)));
  changed.link.excluded = false;
  expect(() => restore(changed)).toThrow();
});
it("respects a second pin, the probe budget and both classes of clearance", () => {
  const t = solve(input),
    u = pinInTrial(t, 0, "B.middle");
  expect(u.s.pins.length).toBe(2);
  expect(holds(select(u)!.r, u.s.pins)).toBe(true);
  expect(solve({ ...input, budget: 0 }).query.cutoff).toBe(true);
  expect(() => solve({ ...input, pins: [] })).toThrow();
  const neck = (diameter: number) =>
    solve({ ...input, site: { ...site, A: { x: 24, diameter } } });
  expect(select(neck(2.5))!.r.status).toBe("reserve");
  expect(neck(2.375).entries).toHaveLength(0);
  expect(pinInTrial(t, 0, "bridge").s.pins).toHaveLength(0);
});
