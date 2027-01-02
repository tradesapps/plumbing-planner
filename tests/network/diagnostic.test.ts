import { it, expect } from "vitest";
import { v } from "../../src/geom";
import { intake } from "../../src/network/run";
import { verticalBounds } from "../../src/network/bounds";
import { solve } from "../../src/network/search";
import type { Site } from "../../src/network/model";
it("separates an inlet height bound from a sampling failure", () => {
  const s: Site = {
    sources: [{ id: "A", point: v(4, 3, 0), size: 3, axis: v(0, -1, 0) }],
    out: { id: "D", point: v(40, 0, 0), size: 4, axis: v(1, -1 / 48, 0) },
    wood: [],
  };
  const b = verticalBounds();
  expect(Math.min(...b.map((q) => q.need))).toBe(4.1875);
  expect(solve(s, { maxBends: 2 }).blocked.join()).toContain("4.1875");
  s.sources[0].point.y = 5;
  expect(solve(s, { maxBends: 0 }).blocked).toEqual([]);
});
it("does not ignore an incoming heading or read a suggested answer", () => {
  const s = intake({
    sources: [
      {
        service: "drain",
        terminal: { point: [0, 9, 0], axis: [0, 0, 1], size: 2 },
      },
    ],
    receiver: { point: [0, 0, 6], size: 2, axis: [0, -1, 0] },
    obstacles: [],
    get answer() {
      throw Error("forbidden");
    },
  });
  const r = solve(s, { maxBends: 1 });
  expect(r.solutions.length).toBe(0);
  expect(r.blocked.join()).toContain("level");
  expect(r.rejected[0].conflicts.join()).toContain("fall");
});
it("finds an opposed pair only with room to seat the vent hub, separately flags nominal geometry", () => {
  const s: Site = {
    sources: [
      {
        id: "top",
        point: v(0, 25, -8),
        size: 2,
        axis: v(0, -1 / 48, 1),
        dfu: 2,
      },
      { id: "up", point: v(6, 0, 0), size: 1.5, axis: v(0, 1, 0), vent: true },
    ],
    out: { id: "out", point: v(0, 0, 0), size: 2, axis: v(0, -1, 0) },
    wood: [],
    nominalPitch: true,
  };
  const r = solve(s, { maxBends: 1 });
  expect(r.solutions[0].bends.map((b) => b.part)).toEqual(["300", "331"]);
  expect(r.solutions[0].joins[0].part).toBe("401");
  expect(r.solutions[0].warnings.join()).toContain("Nominal");
  s.sources[1].point.x = 4.7;
  expect(solve(s, { maxBends: 1 }).solutions.length).toBe(0);
  s.sources[1].point.x = 6;
  s.nominalPitch = false;
  expect(solve(s, { maxBends: 1 }).solutions.length).toBe(0);
});

it("resolves a known miss by search resolution alone", async () => {
  const { challenge } = await import("../../src/network/run");
  const a = challenge(15),
    b = challenge(2);
  expect(a.site).toEqual(b.site);
  expect(a.result.blocked.length).toBe(0);
  expect(a.result.solutions.length).toBe(0);
  expect(a.result.partial).toBeDefined();
  expect(b.result.solutions[0].bends.map((e) => e.part)).toEqual([
    "324",
    "324",
  ]);
  expect(b.result.stats.budget).toBe(true);
}, 20000);
