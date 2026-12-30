import { expect, it } from "vitest";
import {
  evaluate,
  exportStudy,
  farTurn,
  withTrap,
} from "../../src/pass/bypass";
import { demo } from "../../src/pass/receiver";
import { endTest } from "../../src/pass/ends";

it("links every station to a rigid trap and keeps room for the takeoffs", () => {
  for (const source of ["print", "table"] as const)
    for (const flip of [1, -1]) {
      const r = demo();
      if (flip === -1) {
        r.main.sign = -1;
        r.main.z = r.extent - r.main.z;
        r.fixtureZ = r.extent - r.fixtureZ!;
        r.boresZ = r.extent - r.boresZ;
        r.main.x *= -1;
        r.section.extent.main *= -1;
        r.section.extent.shower *= -1;
        for (const h of r.section.gates) h.x *= -1;
      }
      for (const frac of [0, 0.12, 0.5, 0.675, 1]) {
        const a = evaluate(r, source, frac, "unknown");
        const { q } = a.trial;
        expect(a.state).toBe("seat");
        expect(q.endGap).toBeGreaterThanOrEqual(0.25 - 1e-9);
        expect(q.lengths).toBeGreaterThanOrEqual(-1e-9);
        expect(q.terminalError).toBeLessThan(1e-9);
        expect(q.v.angleTo(q.b)).toBeCloseTo(Math.PI / 4, 12);
        expect(q.v.angleTo(a.trial.k)).toBeCloseTo(Math.PI / 2, 12);
        expect(q.pipes.feed.a.distanceTo(a.trial.shoulder)).toBeLessThan(1e-9);
        expect(
          endTest(r, a.trial.start, flip === 1 ? "FFF" : "NNN").excluded,
        ).toBe(false);
        expect(exportStudy(a).lengths).toHaveLength(5);
        expect(withTrap(r, source, 0.75, 2.5, q.upper + 0.001).axial).toBe(
          false,
        );
        expect(withTrap(r, source, 0.75, 2.5, q.lower - 0.001).axial).toBe(
          false,
        );
      }
    }
});
it("separates a centerline hit, degree conflict, deck allowance and insufficient main", () => {
  const r = demo();
  const trial = evaluate(r, "print", 0.5, "unknown");
  expect(trial.body.state).toBe("below");
  expect(trial.minBeyond).toBeCloseTo(47.984183608, 7);
  expect(trial.trial.aperture.radialGap).toBeCloseTo(0.046617324, 8);
  expect(trial.trial.aperture.diameterMargin).toBeCloseTo(-0.031792476, 8);
  expect(trial.trial.tilt).toBeCloseTo(1.19348942, 7);
  expect(
    evaluate(r, "table", 1, "unknown", 0.75, 2.625, {
      vary: "diagonal",
      inPerFt: 0.5,
    }).state,
  ).toBe("conditional");
  expect(evaluate(r, "print", 1, "unknown", 0.75, 2.375).state).toBe("deck");
  for (const pct of [0, 0.5, 1]) {
    const beam = evaluate(r, "print", pct, "header");
    expect(beam.state).toBe("hit");
    expect(beam.header.depth).toBeCloseTo(6.3702077, 6);
    expect(() => exportStudy(beam)).toThrow();
    expect(evaluate(r, "print", pct, "plumb").state).toBe("plumb");
  }
  r.main.length = 120;
  expect(evaluate(r, "print", 0, "unknown").state).toBe("short");
});
it("rejects a reach violation even with enough room on the main", () => {
  const r = demo(),
    start = { depth: 4, z: 30, reach: 7.56 };
  const q = farTurn(r, start, "print");
  expect(q.valid).toBe(true);
  expect(farTurn(r, { ...start, reach: 0 }, "print").valid).toBe(false);
  for (const depth of q.interval) {
    expect(farTurn(r, { ...start, depth }, "print").valid).toBe(true);
  }
  expect(
    farTurn(r, { ...start, depth: q.interval[1] + 0.001 }, "print").valid,
  ).toBe(false);
});
it("accounts for the 706X change by shortening the feed", () => {
  const a = withTrap(demo(), "print", 0.75, 2.5, 128);
  const b = withTrap(demo(), "table", 0.75, 2.5, 128);
  expect(a.feed - b.feed).toBeCloseTo(0.21625, 9);
  expect(a.drop).toBeCloseTo(b.drop, 10);
  expect(a.q.join.distanceTo(b.q.join)).toBeLessThan(1e-9);
});
