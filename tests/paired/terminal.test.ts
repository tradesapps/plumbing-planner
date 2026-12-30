import { it, expect } from "vitest";
import {
  terminalConflict,
  ventAxis,
  type Terminals,
} from "../../src/paired/terminal";
import {
  examples,
  settings,
  solve,
  select,
  serialize,
  restore,
  pinInTrial,
} from "../../src/paired/trial";
import { reproduce } from "../../src/paired/search";
import { checkAssembly } from "../../src/paired/verify";

const fixed = (A: number | null, B: number | null) => ({
  ...settings,
  site: { ...examples.tight.site, vents: { A, B } },
  policy: "opposite" as const,
});
it("a free point is not a plumb connection, even at zero search budget", () => {
  const t = solve(fixed(null, null));
  const { r, choice } = select(t)!;
  const lean = ventAxis(r.A.model.pipe.vent, 0);
  expect(lean.degrees).toBeCloseTo(1.789910608, 8);
  expect(lean.residual).toBeCloseTo(1.436064223, 8);
  expect(checkAssembly(r, [], { A: 0, B: null }).errors).toEqual([
    "A vent direction",
  ]);
  const p = fixed(0, null);
  expect(() => reproduce(p.site, choice)).toThrow(/direction/);
  for (const policy of [
    "menu",
    "adaptive",
    "slide",
    "tape",
    "opposite",
  ] as const) {
    const trial = solve({ ...p, policy, budget: 0 });
    expect(trial.query.answer).toBe("terminal-conflict");
    expect(trial.query.tried).toBe(0);
    expect(serialize(trial).ends).toBeNull();
  }
});
it("solves at two prescribed off-grid directions and conserves each point", () => {
  const t = solve(fixed(0.39, 0.42));
  const { r, c, choice } = select(t)!;
  expect(c.ok).toBe(true);
  expect(t.entries).toHaveLength(1);
  expect(choice.A.grade).toBe(0.39);
  expect(choice.B.grade).toBe(0.42);
  expect(choice.cut).toBe(4.0625);
  expect(r.A.model.pipe.vent.z.toArray()).toEqual([16, 72, 14]);
  expect(r.B.model.pipe.vent.z.toArray()).toEqual([22, 72, 46]);
  const file = JSON.parse(JSON.stringify(serialize(t)));
  expect(restore(file).t.query.fit).toHaveLength(1);
  expect(file.terminals.A.plumbMiss).toBeCloseTo(1.493628568, 8);
  expect(file.terminals.B.residual).toBeLessThan(1e-10);
  file.settings.site.vents.B = 0.43;
  expect(() => restore(file)).toThrow(/vent direction/);
});
it("retains both pinned vent ends during changes and never treats lean as slop", () => {
  const t = pinInTrial(solve(fixed(0.39, 0.42)), 0, "B.vent");
  const other = solve({ ...fixed(0.375, 0.42), pins: t.s.pins });
  expect(other.query.fit).toHaveLength(1);
  const miss = solve({ ...fixed(0.39, 0.420001), pins: t.s.pins });
  expect(miss.query.fit).toHaveLength(0);
  expect(miss.query.counts.some((x) => x.pinnedOut)).toBe(true);
  expect(restore(serialize(miss)).t.s.pins).toEqual(t.s.pins);
});
it("propagates the prescribed axes to the corner and sliding probes", () => {
  for (const policy of ["adaptive", "slide", "tape"] as const) {
    const t = solve({
      ...settings,
      site: { ...examples.inside.site, vents: { A: 0.5, B: 0.375 } },
      policy,
      budget: 200,
    });
    if (policy === "slide") expect(t.query.fit.length).toBeGreaterThan(0);
    for (const q of t.entries)
      expect([q.A.grade, q.B.grade]).toEqual([0.5, 0.375]);
  }
});
it("separates fall from contact and allowance using exact integer thresholds", () => {
  expect(terminalConflict("B", 0.353616, 2.75)?.cause).toBe("branch");
  expect(terminalConflict("B", 0.353617, 2.75)).toBeNull();
  for (const d of [2.375, 2.5]) {
    const limit = d * Math.hypot(1, 1 / 32) + 2.25 / 32;
    expect(
      terminalConflict("A", 0.375, Math.floor(limit * 1e6) / 1e6)?.cause,
    ).toBe(d === 2.375 ? "timber" : "allowance");
    expect(
      terminalConflict("A", 0.375, Math.ceil(limit * 1e6) / 1e6)?.cause,
    ).toBe(d === 2.375 ? "allowance" : undefined);
  }
  const site = {
    ...examples.tight.site,
    A: { x: 25, diameter: 2.5 },
    vents: { A: 0.375, B: 0.375 },
  };
  const t = solve({ ...fixed(null, null), site });
  expect(t.query.answer).toBe("terminal-allowance");
  expect(t.query.near.length).toBe(1);
  expect(t.query.fit).toHaveLength(0);
});
it("rejects ambiguous inputs and refuses to downgrade a direction-constrained file", () => {
  for (const vents of [
    { A: 0 },
    { A: "", B: null },
    { A: 0.37500001, B: null },
    { A: NaN, B: 0 },
    { A: null, B: 0, Z: 1 },
  ]) {
    expect(() =>
      solve({
        ...settings,
        site: { ...examples.original.site, vents: vents as Terminals },
      }),
    ).toThrow();
  }
  const file = serialize(solve(fixed(0, null)));
  expect(file.schema).toBe("reach-site-2");
  expect(() => restore({ ...file, schema: "reach-site-1" })).toThrow();
  expect(() => restore({ ...file, terminalConflicts: [] })).toThrow();
});
