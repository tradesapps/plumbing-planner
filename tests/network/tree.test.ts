import { it, expect } from "vitest";
import { v, dist, angleDeg, sub } from "../../src/geom";
import { solve } from "../../src/network/search";
import { append, blank, compile } from "../../src/network/tree";
import { collector } from "../../src/network/sites";
import type { Site } from "../../src/network/model";

it("selects a shared branch, moves the increase before the overload and compares a second order", () => {
  const site = collector(),
    r = solve(site, { maxBends: 0 });
  const winner = r.solutions[0];
  expect(r.stats.orders).toBe(2);
  expect(winner.joins.map((j) => j.sizes)).toEqual(["2×2×2", "4×4×2", "4×4×2"]);
  expect(winner.pieces).toBe(4);
  expect(winner.increasers[0]).toMatchObject({
    from: "A",
    before: 3,
    after: 4,
  });
  const other = r.solutions.find((q) => q.order !== winner.order)!;
  expect(other.length - winner.length).toBeCloseTo(35.829125, 5);
  expect(winner.legs.find((l) => l.to === "End")).toMatchObject({
    size: 4,
    dfu: 39,
  });
  for (const r of [winner, other]) {
    for (const p of site.sources) {
      let here = p.point,
        id = p.id;
      for (let k = 0; k < 20 && id !== site.out.id; k++) {
        const l = r.legs.find((e) => e.from === id)!;
        expect(dist(l.a, here)).toBeLessThan(1e-7);
        expect(l.grade).toBeGreaterThanOrEqual(0.25 - 1e-9);
        expect(l.exposed).toBeGreaterThanOrEqual(-1e-7);
        here = l.b;
        id = l.to;
      }
      expect(dist(here, site.out.point)).toBeLessThan(1e-7);
    }
    for (const j of r.joins) {
      const side = r.legs.find(
        (l) => l.to === "@" + j.child && l.run === j.child,
      )!;
      const next = r.legs.find((l) => l.from === "@" + j.child)!;
      expect(angleDeg(sub(side.b, side.a), sub(next.b, next.a))).toBeCloseTo(
        45,
        6,
      );
    }
  }
  site.sources[0].dfu = 36;
  expect(solve(site, { maxBends: 0 }).solutions).toHaveLength(0);
});
it("keeps inlet and outlet directions while solving a two-bend offset", () => {
  const s = collector();
  s.sources = s.sources.slice(0, 1);
  s.sources[0].point = v(8, 6, 0);
  const r = solve(s, { maxBends: 2 });
  expect(r.solutions[0].bends.length).toBe(2);
  expect(solve(s, { maxBends: 1 }).solutions).toEqual([]);
});
it("rejects uphill middle sections even when the total has enough fall", () => {
  const site: Site = {
    sources: [{ id: "A", point: v(0, 6, 0), size: 2, dfu: 1 }],
    out: { id: "O", point: v(10, 0, 20), size: 2 },
    wood: [],
  };
  const a = site.sources[0],
    p = v(0, 2, 10),
    q = v(10, 4, 10);
  // Exactly orthogonal outer horizontal components. Choose the first
  // and last direction normal to the uphill middle in three dimensions.
  a.point = v(-0.8, 6, 0);
  site.out.point = v(10.8, 0, 20);
  const graph = append(
    blank(),
    a,
    { points: [a.point, p, q, site.out.point], angles: [90, 90] },
    "O",
  );
  expect([...compile(site, graph)][0].conflicts).toContain(
    "~A:0 → ~A:1 lacks fall",
  );
});
it("separates a conditional four inch slope from the ordinary minimum", () => {
  const s = collector();
  s.sources = s.sources.slice(0, 1);
  const a = s.sources[0];
  a.point.y = 1.25;
  a.axis = s.out.axis = sub(s.out.point, a.point);
  s.allowEighth = true;
  expect(solve(s, { maxBends: 0 }).solutions.length).toBe(0);
  a.size = 4;
  expect(solve(s, { maxBends: 0 }).solutions[0].warnings.join()).toContain(
    "approval",
  );
  s.allowEighth = false;
  expect(solve(s, { maxBends: 0 }).solutions.length).toBe(0);
});
it("does not declare a search stop impossible", () => {
  const s = collector();
  const r = solve(s, { work: 1 });
  expect(r.stats.budget).toBe(true);
  expect(r.solutions).toEqual([]);
  expect(r.blocked).toEqual([]);
  expect(r.partial).toBeDefined();
});
