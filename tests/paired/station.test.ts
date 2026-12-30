import { it, expect } from "vitest";
import { assemble, branch } from "../../src/paired/assembly";
import { checkAssembly } from "../../src/paired/verify";
import { findPair } from "../../src/paired/search";
import { pin, holds } from "../../src/paired/assembly";
import { reproduce } from "../../src/paired/search";
import {
  examples,
  solve,
  settings,
  select,
  restore,
  serialize,
} from "../../src/paired/trial";
import { radius, balance } from "../../src/paired/slide";

const site = {
  A: { x: 25, diameter: 2.75 },
  B: { x: 26.71875, diameter: 2.75 },
};
function place(motion: number) {
  return assemble(
    branch("A", { x: 25 - motion, grade: 0.5 }, 2.75, false, 3.1875, 25),
    branch(
      "B",
      { x: 26.71875 + motion, grade: 0.375 },
      2.75,
      false,
      0,
      26.71875,
    ),
  );
}

it("moves the two drops in opposite directions without moving any opening", () => {
  const fixed = place(0),
    moved = place(1 / 32);
  expect(findPair(site, 200).answer).toBe("menu-miss");
  expect(fixed.main.gap).toBeCloseTo(-0.044320589916, 10);
  expect(moved.main.gap).toBeCloseTo(0.018145526664, 10);
  expect(moved.status).toBe("fit");
  for (const s of ["A", "B"] as const) {
    expect(moved[s].model.job.site.openings).toEqual(
      fixed[s].model.job.site.openings,
    );
    expect(moved[s].model.job.site.members).toEqual(
      fixed[s].model.job.site.members,
    );
  }
  const check = checkAssembly(moved);
  expect(check.ok).toBe(true);
  expect(check.walls[0].reserve[0]).toBeCloseTo(0.0457904011, 9);
  expect(check.walls[1].reserve[0]).toBeCloseTo(0.0579835474, 9);
});
it("checks against the real openings even when the pipe misses", () => {
  const amber = place(0.1),
    red = place(0.18);
  expect(amber.status).toBe("reserve");
  expect(checkAssembly(amber).errors).toEqual(["A allowance", "B allowance"]);
  expect(red.status).toBe("branch");
  expect(checkAssembly(red).errors).toContain("A collision");
});

it("balances clearance and link at the two extreme bore faces for fixed grades", () => {
  const q = balance(site, 0.5, 0.375)!;
  expect(q.ax).toBeLessThan(25);
  expect(q.bx).toBeGreaterThan(site.B.x);
  const r = assemble(
    branch("A", { x: q.ax, grade: 0.5 }, 2.75, false, q.cut, 25),
    branch("B", { x: q.bx, grade: 0.375 }, 2.75, false, 0, site.B.x),
  );
  expect(r.status).toBe("fit");
  expect(q.slack).toBeCloseTo(0.0290983043747, 10);
  for (const v of [
    r.main.gap,
    r.cuts["A.before"]!.gap,
    r.A.independent.reserve[0],
    r.B.independent.reserve[0],
  ])
    expect(v).toBeCloseTo(q.slack, 10);
  expect(radius(2.75, 0.5) - (25 - q.ax)).toBeCloseTo(q.slack, 10);
  expect(balance(site, 0.25, 0.375)).toBeNull();
});

it("keeps the centered budget and survives reopening the chosen ends", () => {
  expect(findPair(site, 64, [], "slide").answer).toBe("cutoff");
  const s = solve({ ...settings, site, policy: "slide" });
  expect(s.query.fit.length).toBe(16);
  const record = serialize(s, 1);
  const replay = restore(JSON.parse(JSON.stringify(record)));
  expect(serialize(replay.t, replay.index)).toEqual(record);
  expect(record.settings.site).toEqual(site);
  const q = select(s)!.choice;
  expect(() => reproduce(site, { ...q, A: { ...q.A, x: 24.81 } })).toThrow();
});

it("preserves one wall's pinned drop when the other bore moves", () => {
  const t = solve({ ...settings, site, policy: "slide" });
  const r = select(t)!.r;
  for (const id of ["A.drop", "A.wall"] as const) {
    const held = [pin(r, id)];
    const s = { ...site, B: { ...site.B, x: 26.725 } };
    const trials = findPair(s, 100, held, "slide");
    expect(trials.fit.length).toBeGreaterThan(0);
    for (const q of trials.fit)
      expect(holds(reproduce(s, q, held).r, held)).toBe(true);
  }
});
it("reports a wood-clear route separately when a larger displacement spends the allowance", () => {
  const { site } = examples.rim;
  const results = findPair(site, 100, [], "slide");
  expect(results.fit).toHaveLength(0);
  expect(results.near.length).toBeGreaterThan(0);
  for (const q of results.near) {
    const { c } = reproduce(site, q);
    expect(c.ok).toBe(false);
    expect(c.walls.every((w) => w.physical[0] > 0)).toBe(true);
    expect(q.clearance).toBeLessThan(0);
  }
});

import { pinInTrial } from "../../src/paired/trial";
import type { TubeId } from "../../src/paired/assembly";

it("can recover all 17 held cuts separately and together, including the translated link", () => {
  const t = solve({ ...settings, site, policy: "slide" });
  const base = select(t)!.r;
  const pins = (Object.keys(base.cuts) as TubeId[]).map((id) => pin(base, id));
  const other = { ...site, B: { ...site.B, x: 26.725 } };
  for (const locked of [...pins.map((p) => [p]), pins]) {
    const result = findPair(other, 100, locked, "slide");
    expect(result.fit.length).toBeGreaterThan(0);
    for (const option of result.fit) {
      const replay = reproduce(other, option, locked);
      expect(holds(replay.r, locked)).toBe(true);
      expect(replay.c.ok).toBe(true);
    }
  }
}, 30000);
it("only allows pins from a fit and keeps a pin in an empty search", () => {
  const t = solve({ ...settings, site, policy: "slide" });
  const u = pinInTrial(t, 0, "A.drop");
  expect(u.s.pins).toHaveLength(1);
  expect(t.s.pins).toHaveLength(0);
  const empty = solve({ ...u.s, policy: "menu" });
  expect(empty.entries).toHaveLength(0);
  expect(pinInTrial(empty, 0, "A.drop").s.pins).toHaveLength(0);
  expect(() => pinInTrial(empty, 0, "B.drop")).toThrow();
  const amber = solve({
    ...settings,
    site: examples.rim.site,
    policy: "slide",
  });
  expect(() => pinInTrial(amber, 0, "A.drop")).toThrow();
});
