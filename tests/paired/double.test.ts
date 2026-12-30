import {
  collision,
  fixedMargins,
  dropRange,
  dropStatus,
} from "../../src/paired/drop-panel";
import { it, expect } from "vitest";
import {
  doubleExample,
  installedDrop,
  dropLine,
} from "../../src/paired/double";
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
it.each([
  ["glued", 1 / 64, "fit"],
  ["shifted", 1 / 32, "reserve"],
  ["contact", 3 / 32, null],
] as const)("keeps the installed pipe fixed for %s", (name, offset, status) => {
  const pins = [doubleExample(), installedDrop()];
  const t = solve({
    ...input,
    site: { ...examples[name].site, vents: site.vents },
    pins,
  });
  const selected = select(t);
  expect(selected?.r.status ?? null).toBe(status);
  if (selected) expect(holds(selected.r, pins)).toBe(true);
  const m = fixedMargins(t, "B")!;
  expect(fixedMargins(t, "A")).toBeNull();
  expect(m.offset).toBeCloseTo(-offset, 10);
  // At the outer deck face the inclined cylinder projects left the farthest.
  const edge = 26.375 - 1.125 * 0.035;
  const arc = Math.sqrt(1 + 0.035 ** 2);
  const left = examples[name].site.B.x - 2.625 / 2;
  expect(m.air).toBeCloseTo(edge - 1.1875 * arc - left, 10);
  expect(m.spare).toBeCloseTo(edge - 1.25 * arc - left, 10);
  expect(collision(t)?.side ?? null).toBe(status ? null : "B");
  expect(
    serialize(restore(JSON.parse(JSON.stringify(serialize(t)))).t),
  ).toEqual(serialize(t));
});
it("requires a held pipe spanning both faces of the matching wall", () => {
  expect(dropLine([], "B")).toBeUndefined();
  for (const change of ["depth", "height", "size"]) {
    const p = installedDrop();
    if (change === "depth") p.a.z += 0.01;
    if (change === "height") p.z.y = 0;
    if (change === "size") p.size = 3;
    expect(dropLine([p], "B")).toBeNull();
    expect(
      solve({ ...input, pins: [doubleExample(), p] }).entries,
    ).toHaveLength(0);
  }
});
it("separates the nominal collision from the error in locating its bore", () => {
  const s = { ...input, pins: [doubleExample(), installedDrop()] };
  const at = (x: number) =>
    solve({ ...s, site: { ...site, B: { ...site.B, x } } });
  const t = at(26.375 + 3 / 32);
  const q = fixedMargins(t, "B")!;
  expect(dropRange(q, 0).state).toBe("overlap");
  expect(dropRange(q, 1 / 32).state).toBe("uncertain");
  expect(dropRange(q, 1 / 32).best).toBeCloseTo(0.02239788, 6);
  expect(dropStatus(t)).toContain("Deck underside");
  expect(dropStatus(t)).toContain("Remeasure");
  const mirror = at(26.375 - 3 / 32);
  expect(dropStatus(mirror)).toContain("Top of plate");
  expect(dropRange(fixedMargins(mirror, "B")!, 1 / 32)).toEqual(
    dropRange(q, 1 / 32),
  );
  const blocked = fixedMargins(at(26.375 + 1 / 8), "B")!;
  expect(dropRange(blocked, 1 / 32).state).toBe("overlap");
  expect(dropRange(blocked, 1 / 16).state).toBe("uncertain");
  const centered = fixedMargins(at(26.375), "B")!;
  expect(dropRange(centered, 1 / 32).best).toBe(centered.wood);
  expect(dropRange(centered, 1 / 64).state).toBe("full");
  expect(dropRange(centered, 1 / 32).state).toBe("wood-clear");
});
