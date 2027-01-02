import { it, expect } from "vitest";
import { solve } from "../../src/network/search";
import { offset, obstruction, crossing } from "../../src/network/sites";
import { bathroom, barrier, fitRoom } from "../../src/network/bath";
import { clearMember, apart, ventFace } from "../../src/network/space";
import { dist, v } from "../../src/geom";
import type { Shell, Wood } from "../../src/network/model";

it("the first feasible offset leaves the endpoint interval and comes back", () => {
  const s = offset();
  expect(solve(s, { maxBends: 2 }).solutions).toHaveLength(0);
  const best = solve(s).solutions[0];
  expect(best.bends.map((b) => b.angle)).toEqual([22.5, 45, 22.5]);
  expect(best.space).toBeGreaterThanOrEqual(0.25 - 1e-8);
  expect(Math.abs(best.bends[1].at.x - 0.125)).toBeGreaterThan(1.36);
  expect(solve(offset(2)).solutions[0].bends.length).toBe(2);
});
it("a post forces the more expensive connection order", () => {
  const r = solve(obstruction(), { maxBends: 0 });
  expect(r.solutions[0].length).toBeCloseTo(264.91749, 4);
  expect(r.solutions[0].joins.every((j) => j.parent === "A")).toBe(true);
  expect(r.rejected[0].conflicts.join()).toContain("Pad");
});
it("models bore drift through both faces, the wood edge rule and the pipe cap", () => {
  const s = crossing();
  const q = solve(s, { maxBends: 0 }).solutions[0];
  expect(q.bores).toHaveLength(3);
  expect(q.bores[0].diameter).toBeCloseTo(
    2.375 * Math.hypot(1, 1 / 48) + 1.5 / 48 + 0.125,
    6,
  );
  expect(solve(crossing(3), { maxBends: 0 }).solutions).toEqual([]);
  s.floor!.allowBores = false;
  expect(solve(s, { maxBends: 0 }).solutions).toEqual([]);
  s.floor!.allowBores = true;
  s.sources[0].point.y += 1;
  s.out.point.y += 1;
  expect(solve(s, { maxBends: 0 }).solutions).toEqual([]);
});
it("distinguishes static seats from full seating motion and flat faces from end spheres", () => {
  const s: Shell = {
    node: "M",
    role: "hub",
    a: v(0, 0, 0),
    b: v(0, 2, 0),
    radius: 1,
  };
  const w: Wood = {
    id: "N",
    kind: "blocking",
    min: v(-0.5, 2.25, -0.5),
    max: v(0.5, 2.55, 0.5),
  };
  expect(clearMember(s, w)).toBe(true);
  expect(clearMember(s, w, v(0, 1, 0))).toBe(false);
  expect(apart(s, { ...s, a: v(0, 2, 0), b: v(0, 4, 0) })).toBe(true);
  expect(apart(s, { ...s, a: v(0, 1.99, 0), b: v(0, 4, 0) })).toBe(false);
});
it("blocks the closet only under an actual continuous separator", () => {
  const s = bathroom("swap");
  expect(fitRoom(s).blocked.join()).toContain("J52");
  s.wood.find((w) => w.id === "J52")!.min.z = 3;
  expect(barrier(s, s.sources[1])).toBeUndefined();
});
it("closes the drain and dry path separately and checks all bores and strokes", () => {
  const q = fitRoom(bathroom("side")).solutions[0];
  expect(q.conflicts).toEqual([]);
  expect(q.warnings.join()).toContain("Nominal");
  expect(q.warnings.join()).toContain("vent loop");
  expect(q.bores.length).toBe(12);
  expect(q.strokes.length).toBe(q.pieces);
  expect(q.strokes.flatMap((m) => m.blocked)).toEqual([]);
  const v = q.legs.filter((l) => l.vent);
  expect(dist(v[0].a, ventFace(q.bends.find((b) => b.trap)!.at))).toBeLessThan(
    1e-8,
  );
  expect(q.joins.find((j) => j.child === "Vent")?.inverted).toBe(true);
  for (const l of v)
    if (l.grade !== null) {
      expect(l.a.y).toBeGreaterThanOrEqual(42);
      expect(l.grade).toBeLessThanOrEqual(-0.25 + 1e-8);
    }
  expect(q.legs.find((l) => l.to === "Drain")?.dfu).toBe(4);
}, 30000);
it("a different stud phase changes a miss without an impossibility claim", () => {
  const a = fitRoom(bathroom("opposite")),
    b = fitRoom(bathroom("opposite", 8));
  expect(a.solutions.length).toBe(0);
  expect(a.blocked.length).toBe(0);
  expect(a.rejected[0].conflicts.join()).toContain("92");
  expect(b.solutions[0].legs.some((l) => l.vent)).toBe(true);
}, 30000);

it("design finds competing floor and wall topologies and respects a drilling hold", async () => {
  const { customRoom } = await import("../../src/network/bath");
  const s = customRoom("opposite", 8, 40, 24, 64, true);
  const complete = (q: ReturnType<typeof fitRoom>["solutions"][number]) =>
    q.legs.some((l) => l.run === "Vent");
  const r = fitRoom(s).solutions.filter(complete);
  const wall = r.find((q) =>
    q.joins.some((j) => j.child === "Lav" && j.parent === "Stack"),
  )!;
  const floor = r.find((q) =>
    q.joins.some((j) => j.child === "Lav" && j.parent === "WC"),
  )!;
  expect(floor.pieces).toBe(11);
  expect(wall.pieces).toBe(13);
  expect(wall.length - floor.length).toBeCloseTo(81.2896, 3);
  expect(floor.bores.find((o) => o.wood === "J52")!.diameter).toBeCloseTo(
    2.05666,
    4,
  );
  expect(floor.legs.find((l) => l.from === "@Lav")!.feeds.sort()).toEqual([
    "Lav",
    "WC",
  ]);
  expect(floor.legs.find((l) => l.from === "@Lav")!.dfu).toBe(4);
  s.floor!.allowBores = false;
  expect(
    fitRoom(s)
      .solutions.filter(complete)
      .every((l) => l.bores.every((o) => !o.wood.startsWith("J"))),
  ).toBe(true);
}, 45000);

it("checks loose pipe entry separately from final fit and local seating", async () => {
  const { staging, shortage } = await import("../../src/network/feed");
  const { samples } = await import("../../src/network/run");
  const { site, result } = samples.upper();
  const q = result.solutions[0];
  expect(q.pieces).toBe(7);
  expect(q.bores.length).toBe(1);
  expect(q.legs.find((l) => l.to === "Upper")!.b).toEqual(site.ventOut!.point);
  expect(q.strokes.every((s) => s.blocked.length === 0)).toBe(true);
  const free = staging(site, q);
  expect(free.length).toBe(1);
  expect(free[0].cut).toBeCloseTo(13.12869, 4);
  expect(shortage(free[0])).toBe(0);
  const through = samples.joists();
  const blocked = staging(through.site, through.result.solutions[0]);
  expect(shortage(blocked[0])).toBeGreaterThan(28);
}, 20000);
