import { expect, it } from "vitest";
import {
  receiverFromJob,
  receiver,
  toMain,
  exact,
  demo,
} from "../../src/pass/receiver";
const site = demo(),
  gate = site.section.gates[2];
const main = site.main;
it("bounds the head loss to the entire main via its downstream end", () => {
  const a = receiver(site);
  expect(a.blocked).toBe(3);
  const row = a.rows[2];
  expect(row.hole.low).toBeCloseTo(
    4.5 + Math.hypot(6, 186) / 48 - 8.25 - 0.0625 * Math.hypot(1, 1 / 48),
    9,
  );
  expect(row.under.low).toBeCloseTo(1.125, 9);
  for (const k of a.rows) {
    for (let n = 0; n <= 144; n++) {
      const deficit =
        4.5 + Math.hypot(k.x - main.x, 42 + n) / 48 - 5.25 - n / 48;
      expect(deficit).toBeGreaterThan(k.hole.low);
    }
  }
});
it("keeps an early tie-in open, handles reversed flow and does not round contact away", () => {
  const g = { ...gate, diameter: 2.375, x: 38 };
  for (const sign of [-1, 1] as const) {
    const m = { ...main, sign, depth: 4.5 };
    const here = toMain(g, 72, m, 0.25, 9.25);
    expect(here.blocked).toBe(false);
    expect(here.hole.low).toBeLessThanOrEqual(0);
    expect(here.hole.high).toBeGreaterThanOrEqual(0);
    const short = toMain(g, 72 - sign, m, 0.25, 9.25);
    expect(short.blocked).toBe(true);
    expect(
      toMain(g, 72 - sign, m, 0.25, 9.25, { ...exact, mainError: 1 / 48 })
        .blocked,
    ).toBe(false);
  }
});
it("keeps any below-joist bypass open when the endpoint allows it", () => {
  const under = toMain(
    { ...gate, diameter: 2.25 },
    30,
    { ...main, depth: 8 },
    0.25,
    9.25,
  );
  expect(under.blocked).toBe(true);
  expect(under.under.high).toBeLessThan(0);
  expect(under.barrier).toBe(false);
});
it("allows simultaneous vertical survey errors in the direction most favorable to a route", () => {
  const a = receiver(site, { ...exact, mainError: 0.125, centerError: 0.125 });
  expect(a.blocked).toBe(0);
  expect(a.rows[0].hole.low).toBeCloseTo(
    receiver(site).rows[0].hole.low - 0.25,
    9,
  );
  expect(
    receiver(site, { ...exact, extra: 0.125 }).rows[0].hole.low,
  ).toBeGreaterThan(receiver(site).rows[0].hole.low);
});
it("uses the authored start, direction and joist-top datum and rejects missing heights", () => {
  const job = {
    joistRun: "perpendicular",
    drainOrientation: "horizontal",
    drainDir: "-Y",
    joistKind: "2x10",
    fixtures: [{ kind: "shower", outlet: "floor", x: "5" }],
    drainX: '10"',
    drainY: '80"',
    drainLength: "6",
    drainFromJoist: '-6"',
    joistExtent: "9",
    wallLength: "8",
    joistSpacingIn: 16,
    joistOffset: '12"',
    slopeInPerFt: 0.25,
    constraints: {},
    holes: [1, 2, 3].map((which) => ({
      member: "joist",
      which: String(which),
      y: '30"',
      z: '-4"',
      diameter: "2.75",
    })),
  };
  const p = receiverFromJob({ job });
  expect(p.main).toEqual({ x: 10, z: 80, length: 72, depth: 6, sign: -1 });
  expect(receiver(p).endZ).toBe(8);
  expect(() =>
    receiverFromJob({ job: { ...job, drainFromJoist: "" } }),
  ).toThrow();
  expect(() =>
    receiverFromJob({ job: { ...job, drainLength: "-1" } }),
  ).toThrow();
});
it("a grade-constrained path assembled around a known bore cannot be excluded", () => {
  for (let i = 0; i < 100; i++) {
    const along = 30 + i;
    const dx = (i % 23) + 1;
    const grade = [0.25, 0.375, 0.5][i % 3];
    const center = 4.5;
    const slack = 0.0625;
    const dz = slack * Math.cos(i);
    const dd = slack * Math.sin(i);
    const dist = Math.hypot(dx, along - 30 - dz);
    const required = center + dd + (grade / 12) * dist;
    for (const sign of [-1, 1] as const) {
      const m = {
        x: gate.x + dx,
        z: along - sign * 10,
        depth: required - (grade * 10) / 12,
        length: 48,
        sign,
      };
      expect(toMain(gate, 30, m, grade, 9.25).blocked).toBe(false);
    }
  }
});
it("never closes either external bypass merely because the opening and underside fail", () => {
  const view = receiver(site);
  expect(view.blocked).toBe(3);
  expect(view.sealedBothEnds).toBe(0);
  expect(view.rows.every((k) => k.near.high < 0 && k.far.high < 0)).toBe(true);
  expect(view.rows[2].near.low).toBeCloseTo(Math.hypot(6, 216) / 48 - 8.25, 9);
  expect(view.rows[2].far.low).toBeCloseTo(6 / 48 - 8.25, 9);
  const opposite = receiver({ ...site, main: { ...site.main, sign: -1 } });
  expect(opposite.rows[2].near.low).toBeCloseTo(6 / 48 - 8.25, 9);
  expect(opposite.rows[2].far.low).toBeCloseTo(view.rows[2].near.low, 9);
});
