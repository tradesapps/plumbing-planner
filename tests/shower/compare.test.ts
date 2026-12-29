import { expect, it } from "vitest";
import { trial, jobFor, site } from "../../src/shower/layout";
import { compare } from "../../src/shower/compare";
import { witness } from "../../src/shower/replay";
import { ventRoutes } from "../../src/shower/routes";
import tables from "../../src/shower/bim.json";

it("checks actual size rows and identical modeled inlet stop distances", () => {
  const { A, B, C, HL, ND } = tables["706X"].row;
  expect([ND, A, B - C, HL]).toEqual([2, 6.81, 2.5, 0.75]);
  const w = tables["601"].row;
  expect([w.ND1, w.ND2, w.ND3, w.HL, w.HL1, w.HL2]).toEqual([
    3, 3, 2, 1.5, 1.5, 0.75,
  ]);
  const bend = tables["321"].row;
  expect([bend.ND, bend.HL, bend.A]).toEqual([1.5, 0.687, 1.13]);
});
it("finds conflicting cut datums even on a passing direct control", () => {
  const l = trial("control"),
    source = witness(l);
  const { rows, original, recut } = compare(l);
  expect(original.failed).toEqual(["trap centers", "wye branch"]);
  expect(recut.ok).toBe(true);
  expect(rows.map((r) => +r.delta.toFixed(6))).toEqual([
    0, -0.21625, 0.02625, 0, 0.0675, -0.0675,
  ]);
  expect(witness(l)).toEqual(source);
});
it("replays the same 14 returns, preserving the terminal orientation and deck constraints", () => {
  for (const job of [site(), jobFor("wider")])
    for (const plumb of [false, true]) {
      const r = ventRoutes(job, 0.25, false, plumb);
      for (const { layout: l, verified } of r.routes) {
        const { original, recut, rows } = compare(l);
        expect(original.ok).toBe(false);
        expect(original.failed).toContain("bend 4 center");
        expect(recut.ok).toBe(verified);
        expect(recut.failed.includes("plumb shower")).toBe(plumb);
        expect(recut.failed.includes("vent bore clearance")).toBe(
          job.site.openings[1].diameterIn === 2,
        );
        expect(rows.slice(6).map((r) => +r.delta.toFixed(6))).toEqual([
          -0.01, -0.01, -0.01, -0.005,
        ]);
        expect(rows[3].delta).toBeCloseTo(-0.005, 11);
      }
    }
});
