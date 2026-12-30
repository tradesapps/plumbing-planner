import { it, expect } from "vitest";
import {
  examples,
  select,
  settings,
  solve,
  serialize,
  restore,
  pinInTrial,
} from "../../src/paired/trial";
import { holds } from "../../src/paired/assembly";

const config = {
  ...settings,
  site: examples.original.site,
  policy: "roomier" as const,
};
it("balances gaps only after fixing the original placement", () => {
  const base = solve({ ...config, policy: "combined" }),
    t = solve(config);
  expect(t.entries.length).toBe(base.entries.length);
  expect(t.query.tried).toBeGreaterThan(base.query.tried);
  expect(base.entries[0].gap).toBeCloseTo(0.0267335474, 8);
  expect(t.entries[0].gap).toBeCloseTo(0.7008563214, 8);
  for (const [i, q] of t.entries.entries()) {
    const old = base.entries[i];
    expect(t.query.adjustments[i].prior).toEqual(old);
    for (const key of ["A", "B", "offsetSide", "status"] as const)
      expect(q[key]).toEqual(old[key]);
    expect(q.gap + 1e-9).toBeGreaterThanOrEqual(old.gap);
    expect(q.body + 1e-9).toBeGreaterThanOrEqual(old.body);
    expect(q.clearance).toBeCloseTo(old.clearance, 10);
    expect(select(t, i)!.c.ok).toBe(true);
  }
  expect(restore(JSON.parse(JSON.stringify(serialize(t, 2)))).index).toBe(2);
});
it("charges extra probes to the same budget without losing verified witnesses", () => {
  const first = solve({ ...config, budget: 1 });
  expect(first.query.cutoff).toBe(true);
  expect(first.query.tried).toBe(1);
  expect(first.query.adjustments[0].result).toBe("budget");
  expect(first.entries[0].gap).toBeCloseTo(
    first.query.adjustments[0].prior.gap,
    10,
  );
  const t = solve({ ...config, budget: 21 });
  expect(t.entries).toHaveLength(16);
  expect(t.query.tried).toBe(21);
  expect(t.query.adjustments.filter((q) => q.result === "budget")).toHaveLength(
    11,
  );
});
it("a fixed connector cannot be balanced away", () => {
  const t = solve({ ...config, policy: "combined" });
  const locked = pinInTrial(t, 0, "A.middle");
  const next = solve({ ...locked.s, policy: "roomier" });
  expect(next.query.fit.length).toBeGreaterThan(0);
  for (const [i, q] of next.query.adjustments.entries()) {
    expect(holds(select(next, i)!.r, locked.s.pins)).toBe(true);
    expect(q.result).not.toBe("improved");
  }
});
it("keeps the balanced finite outlet when the link and tail already tie", () => {
  const t = solve({
    ...config,
    site: { ...examples.outlet.site, vents: { A: 0.45, B: 0.44 } },
  });
  expect(t.query.adjustments[0].result).toBe("limited");
  expect(t.entries[0].gap).toBeCloseTo(0.00919027289, 8);
});
import { easier, otherPlacement } from "../../src/paired/room-panel";
it("makes a roomier placement visible without automatically switching sides", () => {
  const t = solve({ ...config, site: examples.trade.site });
  const i = easier(t, 0);
  expect(i).toBeGreaterThan(0);
  expect(t.entries[0].offsetSide).toBe("B");
  expect(t.entries[i].offsetSide).toBe("A");
  expect(t.entries[i].gap).toBeGreaterThan(0.6);
  expect(otherPlacement(t, 0)).toContain("A fall");
  expect(otherPlacement(t, i)).toContain("Return to first");
  expect(t.entries[i].body).toBeGreaterThan(0.35);
  expect(
    easier(solve({ ...config, site: examples.trade.site, budget: 1 }), 0),
  ).toBe(-1);
});
