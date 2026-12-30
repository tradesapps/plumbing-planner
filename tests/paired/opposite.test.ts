import { expect, it } from "vitest";
import { assemble, branch, pin, type TubeId } from "../../src/paired/assembly";
import { checkAssembly, verifyCuts } from "../../src/paired/verify";
import { downstreamWindow } from "../../src/paired/window";
import {
  solve,
  select,
  serialize,
  restore,
  examples,
  settings,
} from "../../src/paired/trial";
import { findPair } from "../../src/paired/search";
const site = examples.tight.site;
const config = { ...settings, site, policy: "opposite" as const };
it("keeps the two exclusions valid while finding nine centered B alternatives", () => {
  const initial = solve({ ...config, policy: "slide" });
  expect(initial.entries).toHaveLength(0);
  const t = solve(config);
  expect(t.proof).toEqual(initial.proof);
  expect(t.proof.physical.excluded).toBe(true);
  expect(t.query.fit).toHaveLength(9);
  for (let i = 0; i < t.entries.length; i++) {
    const { r, c, choice } = select(t, i)!;
    expect(c.ok).toBe(true);
    expect(choice.offsetSide).toBe("B");
    expect(r.cuts["A.middle"]).toBeUndefined();
    expect(r.cuts["B.middle"]!.fall).toBeCloseTo(0.375, 9);
    for (const side of ["A", "B"] as const) {
      const ref = branch(side, choice[side], 2.75);
      expect(r[side].model.job).toEqual(ref.model.job);
      expect(r[side].model.pipe.drop.a).toEqual(ref.model.pipe.drop.a);
      for (const k of ["arm", "stub", "vent", "wall"] as const)
        expect(r[side].model.pipe[k]).toEqual(ref.model.pipe[k]);
    }
  }
  const { r, choice } = select(t)!;
  expect(choice.cut).toBe(4);
  expect(r.main.gap).toBeCloseTo(0.375162169423, 10);
  expect(r.main.outlet.gap).toBeCloseTo(0.437260498384, 10);
  expect(r.B.model.pipe.branch.gap).toBeCloseTo(4.377089764530, 10);
  expect(r.B.model.offset!.before.gap).toBeCloseTo(
    r.B.model.pipe.branch.gap,
    10,
  );
  expect(r.cross!.profile).toBeGreaterThan(0.375);
});
it("locates both ends of the downstream cut range and balances link and outlet", () => {
  for (const g of [0.36, 0.375, 0.48, 0.5])
    for (const h of [0.36, 0.375, 0.44, 0.5]) {
      const A = { x: 25, grade: g },
        B = { x: 26.375, grade: h },
        w = downstreamWindow(A, B)!;
      const a = branch("A", A, 2.75),
        at = (cut: number) => assemble(a, branch("B", B, 2.75, false, cut));
      expect(at(w.lo).main.gap).toBeCloseTo(0, 10);
      expect(at(w.hi).main.outlet.gap).toBeCloseTo(0, 10);
      expect(at(w.lo - 0.00001).main.gap).toBeLessThan(0);
      expect(at(w.hi + 0.00001).main.outlet.gap).toBeLessThan(0);
      const best = at(w.best);
      expect(best.main.gap).toBeCloseTo(best.main.outlet.gap, 10);
      expect(w.spare).toBeCloseTo(best.main.gap, 10);
      expect(w.spare).toBeGreaterThanOrEqual(w.tape!.gap - 1e-10);
    }
});
it("replays B connector ends and refuses a changed bend side or altered stop", () => {
  const t = solve(config),
    { r } = select(t)!;
  const pins = (Object.keys(r.cuts) as TubeId[]).map((k) => pin(r, k));
  const locked = solve({ ...config, pins });
  expect(locked.query.fit).toHaveLength(1);
  const file = JSON.parse(JSON.stringify(serialize(locked)));
  expect(checkAssembly(select(restore(file).t)!.r, pins).ok).toBe(true);
  expect(findPair(site, 200, pins, "slide").fit).toHaveLength(0);
  file.selected.offsetSide = "A";
  expect(() => restore(file)).toThrow(/selection/);
  const input = {
    A: r.A.placement,
    B: r.B.placement,
    bDiameter: 2.75,
    aDiameter: 2.75,
    cut: 4,
  };
  expect(() => verifyCuts(input, r.cuts)).toThrow(/offset/);
  const bad = structuredClone(r.cuts);
  bad["B.middle"]!.a.y += 0.0001;
  expect(verifyCuts({ ...input, offsetSide: "B" }, bad).errors).toContain(
    "B first 45",
  );
});
it("reports a cutoff when B probes remain and keeps obstruction separate", () => {
  expect(solve({ ...config, budget: 0 }).query.answer).toBe("cutoff");
  expect(solve({ ...config, site: examples.blocked.site }).query.answer).toBe(
    "openings-block-patterns",
  );
});
