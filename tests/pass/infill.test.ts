import { expect, it } from "vitest";
import {
  fitInsert,
  parking,
  infillMotion,
  sleeveLength as L,
} from "../../src/pass/infill";
import { proposeB, proposalPacket } from "../../src/pass/coupled";
const base = {
  positions: { a: 111, b: 115 },
  loose: true,
  extra: 1.59375,
  headroom: 0.8125,
  budget: 20,
};
const { a } = proposalPacket(base, 8).crossingB.pipes[4];
const req = {
  ...base,
  loose: false,
  top: { x: a.x, bottom: a.y, installed: true },
};
const menu = proposeB(req);
if (menu.status !== "menu") throw Error(menu.status);
const q = menu.rows[1].over;
it("separates a blocked one-piece start from an open-front infill", () => {
  expect(menu.solutions).toHaveLength(0);
  const fit = fitInsert(q, "outside", 3);
  expect(fit.pass).toBe(true);
  expect(fit.maxPiece).toBeCloseTo(7.94703196142305, 11);
  expect(fit.cuts.reduce((x, y) => x + y)).toBeCloseTo(q.pipes[0].length, 11);
  const fail = fitInsert(q, "inside", 3);
  expect(fail.margin).toBe(-0.625);
  expect(() => infillMotion(fail, 1)).toThrow();
  expect(() => proposalPacket(req, 2)).toThrow();
});
it("reverses the preferred parking position on a long insert", () => {
  expect(parking.map((k) => fitInsert(q, k, 9).pass)).toEqual([
    true,
    false,
    false,
    false,
  ]);
  expect(parking.map((k) => fitInsert(q, k, 8).pass)).toEqual([
    true,
    false,
    true,
    true,
  ]);
  expect(parking.map((k) => fitInsert(q, k, 6).pass)).toEqual([
    true,
    true,
    true,
    true,
  ]);
});
it("checks interval ends and separate axial motions", () => {
  for (const k of parking) {
    const p = fitInsert(q, k, 6);
    for (const station of [0, 0.1, 0.5, 1]) {
      const lo = fitInsert(q, k, p.minPiece, station),
        hi = fitInsert(q, k, p.maxPiece, station);
      expect(lo.pass).toBe(true);
      expect(hi.pass).toBe(true);
      expect(fitInsert(q, k, p.minPiece - 1e-6, station).pass).toBe(false);
      expect(fitInsert(q, k, p.maxPiece + 1e-6, station).pass).toBe(false);
    }
    const start = infillMotion(p, 0),
      end = infillMotion(p, 1);
    expect(start.rise).toBe(27 / 32);
    expect(start.fall).toBe(-0.75);
    expect(start.show).toBe(false);
    expect(end.lowSleeve.dy).toBe(p.s);
    expect(end.highSleeve.dy).toBe(p.t);
    expect(end.front).toBe(0);
    for (let i = 0; i <= 70; i++) {
      const f = infillMotion(p, i / 70);
      if (f.lowSleeve.visible && f.highSleeve.visible)
        expect(f.highSleeve.dy - f.lowSleeve.dy).toBeGreaterThanOrEqual(
          L - 1e-9,
        );
      if (f.show && f.front > 0) expect(f.rise + Math.abs(f.fall)).toBe(0);
    }
  }
});
