import { it, expect } from "vitest";
import {
  settings,
  examples,
  solve,
  select,
  serialize,
  restore,
} from "../../src/paired/trial";
import { pin, holds, type TubeId } from "../../src/paired/assembly";
import { outletBound } from "../../src/paired/outlet";
import { findPair } from "../../src/paired/search";
const config = (k: "outlet" | "reduced" | "exhausted") => ({
  ...settings,
  policy: "combined" as const,
  site: { ...examples[k].site, vents: { A: 0.45, B: 0.44 } },
});

it("balances a real link and outlet by moving only A, even when neither separate search works", () => {
  const c = config("outlet");
  for (const policy of ["slide", "opposite"] as const)
    expect(solve({ ...c, policy }).entries).toHaveLength(0);
  const t = solve(c),
    { r, choice } = select(t)!;
  expect(choice.offsetSide).toBe("B");
  expect(choice.A.x).toBeCloseTo(25.82725637037, 9);
  expect(choice.B.x).toBe(26.25);
  expect(r.main.gap).toBeCloseTo(0.009190272892, 10);
  expect(r.main.outlet.gap).toBeCloseTo(r.main.gap, 9);
  expect(choice.clearance).toBeCloseTo(r.main.gap, 9);
  expect(t.outlet.centered.excluded).toBe(true);
  expect(t.outlet.reserve.excluded).toBe(false);
  expect(t.outlet.centered.b?.upperMicros).toBe(10345664);
});
it("separates a wood-clear witness from a proved exclusion in all three shapes", () => {
  const t = solve(config("reduced")),
    q = select(t)!;
  expect(q.r.status).toBe("reserve");
  expect(q.c.errors).toEqual(["A allowance"]);
  expect(t.outlet.reserve.excluded).toBe(true);
  expect(t.outlet.physical.excluded).toBe(false);
  expect(q.choice.clearance).toBeCloseTo(-0.053339019195, 9);
  const stop = solve(config("exhausted"));
  expect(stop.entries).toHaveLength(0);
  expect(stop.outlet.physical.b?.upperMicros).toBe(10340145);
  expect(stop.outlet.physical.excluded).toBe(true);
  expect(stop.proof.physical.excluded).toBe(true);
  const file = JSON.parse(JSON.stringify(serialize(stop)));
  file.outlet.physical.b.upperMicros++;
  expect(() => restore(file)).toThrow(/outlet/);
});
it("restrains the shift and length with real pipe endpoints", () => {
  const configA = config("outlet");
  const { r } = select(solve(configA))!;
  const pins = (Object.keys(r.cuts) as TubeId[]).map((k) => pin(r, k));
  for (const p of [...pins.map((p) => [p]), pins]) {
    const t = solve({ ...configA, pins: p });
    const best = select(t)!;
    expect(best.c.ok).toBe(true);
    expect(holds(best.r, p)).toBe(true);
  }
});
it("declines to claim a fixed-angle exclusion for unknown or conflicting directions", () => {
  const site = examples.exhausted.site;
  for (const v of [
    undefined,
    { A: null, B: 0.4 },
    { A: 0.4, B: null },
    { A: 0, B: 0.4 },
  ])
    expect(outletBound({ ...site, vents: v }, "physical")).toBeNull();
  const q = config("outlet");
  expect(solve({ ...q, budget: 0 }).query.answer).toBe("cutoff");
  expect(solve({ ...q, budget: 1 }).query.fit).toHaveLength(1);
});
it("covers both positions for the pair and the direct path in a shared probe budget", () => {
  const site = {
    ...examples.original.site,
    A: { x: 20, diameter: 2.75 },
    B: { x: 29, diameter: 2.75 },
    vents: { A: 0.375, B: 0.375 },
  };
  const result = findPair(site, 10, [], "combined");
  expect(result.fit.some((q) => q.cut === 0)).toBe(true);
  expect(result.fit.some((q) => q.cut && q.offsetSide === "A")).toBe(true);
  expect(result.tried).toBeLessThanOrEqual(3);
});
