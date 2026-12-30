import { it, expect } from "vitest";
import {
  armAt,
  gradeBand,
  sample,
  compatible,
  interpretation,
} from "../../src/paired/survey";
import { minGrade } from "../../src/study/site";
import {
  solve,
  settings,
  examples,
  restore,
  serialize,
  pinInTrial,
  select,
} from "../../src/paired/trial";
import { holds } from "../../src/paired/assembly";

const input = {
  ...settings,
  site: examples.survey.site,
  reading: sample,
  policy: "roomier" as const,
};
it("keeps all rounded known placements, including limits, and rejects adjacent grades outside", () => {
  for (const step of [1 / 8, 1 / 16, 1 / 32, 1 / 64]) {
    const tick = (n: number) => Math.round(n / step) * step;
    for (let i = 0; i <= 128; i++) {
      const g = minGrade + ((0.5 - minGrade) * i) / 128;
      const p = armAt(g);
      const r = { ...sample, step, run: tick(p.run), drop: tick(p.drop) };
      const b = gradeBand(r)!;
      expect(g).toBeGreaterThanOrEqual(b.lo - 1e-10);
      expect(g).toBeLessThanOrEqual(b.hi + 1e-10);
      expect(compatible(r, b.lo)).toBe(true);
      expect(compatible(r, b.hi)).toBe(true);
      if (b.lo > minGrade) expect(compatible(r, b.lo - 1e-6)).toBe(false);
      if (b.hi < 0.5) expect(compatible(r, b.hi + 1e-6)).toBe(false);
    }
  }
});
it("recovers a grade band even when forcing exact marks gives nothing", () => {
  const early = solve({ ...input, reading: { ...sample, mode: "literal" } });
  expect(early.entries).toHaveLength(0);
  const t = solve(input);
  expect(t.survey?.band?.lo).toBeCloseTo(0.40515907, 7);
  expect(t.survey?.band?.hi).toBeCloseTo(0.42071788, 7);
  const mid = select(t)!;
  expect(mid.choice.clearance).toBeCloseTo(0.00004714, 7);
  expect(t.s.pins).toHaveLength(0);
  const high = solve({ ...input, reading: { ...sample, mode: "high" } });
  expect(high.query.fit).toHaveLength(0);
  expect(select(high)!.choice.clearance).toBeCloseTo(-0.00071031, 7);
  const low = solve({ ...input, reading: { ...sample, mode: "low" } });
  expect(low.query.fit.length).toBeGreaterThan(0);
  expect(select(low)!.choice.clearance).toBeCloseTo(0.000804067, 7);
});
it("pins exactly after choosing a hypothesis, even if a different reading is requested", () => {
  const t = pinInTrial(solve(input), 0, "A.arm");
  const u = solve({ ...t.s, reading: { ...sample, mode: "high" } });
  expect(u.entries.length).toBeGreaterThan(0);
  expect(holds(select(u)!.r, t.s.pins)).toBe(true);
  expect(
    solve({ ...u.s, reading: { ...sample, run: 3 } }).entries,
  ).toHaveLength(0);
  expect(t.s.pins).toEqual(u.s.pins);
  const released = pinInTrial(u, 0, "A.arm");
  expect(released.s.pins).toEqual([]);
  expect(select(released)!.choice.status).toBe("reserve");
});
it("preserves an exact vent direction within a reading or shows no route", () => {
  for (const A of [0.41, 0.45]) {
    const t = solve({
      ...input,
      site: { ...input.site, vents: { A, B: null } },
    });
    if (A === 0.41) expect(select(t)!.choice.A.grade).toBe(A);
    else expect(t.entries.length).toBe(0);
  }
});
it("retains the observation in a saved trial and checks the scenario on import", () => {
  const t = solve(input);
  const saved = JSON.parse(JSON.stringify(serialize(t)));
  expect(saved.schema).toBe("reach-site-3");
  expect(restore(saved).t.s.reading).toEqual(sample);
  saved.survey.band.hi += 0.001;
  expect(() => restore(saved)).toThrow(/tape/);
});
it("validates increments, empty readings and search limits", () => {
  expect(() => interpretation({ ...sample, run: 3.2 })).toThrow(/mark/);
  expect(() =>
    interpretation({ ...sample, mode: "unexpected" as never }),
  ).toThrow();
  expect(gradeBand({ ...sample, run: 1 })).toBeNull();
  expect(solve({ ...input, budget: 0 }).query.cutoff).toBe(true);
  expect(
    solve({ ...input, reading: { ...sample, run: 1 } }).entries,
  ).toHaveLength(0);
});
