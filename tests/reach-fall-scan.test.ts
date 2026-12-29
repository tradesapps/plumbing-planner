import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { fresh, remember, adopt } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import {
  fallScan,
  matchedRow,
  matchedPair,
  matchedProbe,
} from "../src/reach/fall-scan";
import { replay } from "./reach/reference";
const exact = { position: 0, direction: 0 };
for (const trap of [null, 65])
  for (const angle of [22.5, 45] as const)
    it("exposes gaps on planted off-grid pairs " + angle + " " + trap, () => {
      const base = fresh();
      base.pose = {
        ...base.pose,
        angle,
        trap,
        lead: trap === null ? null : 1,
        turn: -115.5,
        roll: 23.456,
      };
      const saved = remember(base, targetAt(base.pose));
      expect(
        fallScan(saved, 0.25, exact).rows.some((r) => r.roll === 23.456),
      ).toBe(true);
      const s = { ...saved, pose: { ...base.pose, roll: 10.15, turn: 0 } };
      const grid = fallScan(s, 0.25, exact);
      expect(grid).toMatchObject({ tested: 182, unsampled: true, rows: [] });
      const fit = matchedPair(s, 0.25, exact, 23.456, -115.5);
      const probe = matchedProbe(s, 0.25, exact, 23.456);
      expect(probe.examples[0].distance).toBeLessThan(1e-9);
      expect(probe.examples[0].degrees).toBeLessThan(1e-8);
      expect(fit.pose).toEqual(base.pose);
      expect(adopt(s, fit.pose).locks).toEqual(s.locks);
      expect(matchedRow(s, 0.25, exact, 23.456).intervals).toHaveLength(1);
      expect(() => matchedPair(s, 0.25, exact, 23.456, -112)).toThrow();
      const limits = { position: 0.4, direction: 5 };
      const scan = fallScan(s, 0.25, limits);
      expect(scan.rows.length).toBeGreaterThan(0);
      const t = targetAt(saved.pose);
      for (const { roll, intervals } of scan.rows) {
        for (const [a, b] of intervals) {
          const mid = (a + b) / 2;
          const ref = replay({ ...s.pose, roll, turn: mid });
          expect(
            new V(...ref.slice(0, 3)).distanceTo(t.point),
          ).toBeLessThanOrEqual(0.40000001);
          expect(
            (new V(...ref.slice(3)).angleTo(t.axis) * 180) / Math.PI,
          ).toBeLessThanOrEqual(5.0000001);
          expect(-12 * ref[5]).toBeGreaterThanOrEqual(
            0.25 * Math.hypot(ref[3], ref[4]) - 1e-10,
          );
          expect(matchedPair(s, 0.25, limits, roll, mid).pose.roll).toBe(roll);
        }
      }
    });
it("retains the two ends of the chart and respects an installed suffix", () => {
  const base = fresh();
  base.pose.turn = -55;
  base.pose.roll = 180;
  const s = remember(base, targetAt(base.pose));
  const report = fallScan(s, 0.25, { position: 0.01, direction: 0.01 });
  expect(report.rows.map((r) => r.roll)).toEqual([-180, 180]);
  s.locks.first = "pin";
  expect(fallScan(s, 0.25, exact)).toMatchObject({
    tested: 1,
    unsampled: false,
  });
  expect(() => matchedRow(s, 0.25, exact, -180)).toThrow();
  s.locks.last = "installed";
  expect(fallScan(s, 0.25, exact).rows).toEqual([
    { roll: 180, intervals: [[-55, -55]] },
  ]);
  expect(() => matchedPair(s, 0.25, exact, 180, 0)).toThrow();
});
