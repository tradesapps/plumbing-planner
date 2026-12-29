import { it, expect } from "vitest";
import { pinTravel } from "../src/reach/pin-travel";
import { replayWalk, shiftOutlet, walkTravel } from "../src/reach/pin-walk";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";

const { s } = replayWalk([1]);
it("replays the two boundaries of all 95 bands, including single roll centers", () => {
  const x = walkTravel(s);
  expect(x.union).toHaveLength(95);
  expect(x.covered).toBeCloseTo(2.1697687383, 9);
  for (const [a, b] of x.union)
    for (const u of [a, b]) {
      const trial = shiftOutlet(s, u * 32);
      expect(trial.cmd).toBeTruthy();
      expect(replayWalk([1, u * 32]).s.pose.gap).toBe(s.pose.gap);
    }
  for (let i = -96; i <= 128; i++) {
    expect(x.union.some(([a, b]) => a <= i / 32 && b >= i / 32)).toBe(
      !!shiftOutlet(s, i).cmd,
    );
  }
});
const errors = { connector: 0.01, outlet: 0.01, turn: 0.25 };
it("checks each mark at its endpoints and each gap with independent rigid rotations", () => {
  for (const angle of [22.5, 45] as const) {
    const job = { ...s, pose: { ...s.pose, angle, turn: 63, roll: -4 } };
    const v = replay(job.pose),
      axis = v.slice(3);
    const point = v.slice(0, 3).map((x, i) => x + 5 * axis[i]);
    const r = {
      axis,
      degrees: 1,
      minConnector: 1.5,
      maxConnector: 8,
      minCut: 5.25,
      maxCut: 6.25,
      tolerance: 0.0345,
      minimumFall: 0.25,
    };
    const out = pinTravel(job, point, r, errors, [-0.5, 0.5], 0.03125);
    expect(out.nearest!.adjust).toBeLessThan(0);
    expect(placeOutlet(job, out.nearest!.cmd).pose.gap).toBe(3);
    const worst = (cut: number, d: number) => {
      let value = 0;
      for (const a of [-0.01, 0.01])
        for (const l of [-0.01, 0.01])
          for (const t of [62.75, 63.25]) {
            const m = replay({ ...job.pose, gap: 3 + a, turn: t });
            value = Math.max(
              value,
              Math.hypot(
                ...point.map(
                  (x, i) =>
                    x + d * axis[i] - m[i] - (cut - 0.75 + l) * m[i + 3],
                ),
              ),
            );
          }
      return value;
    };
    for (const {
      cut,
      span: [a, b],
    } of out.rows) {
      expect(worst(cut, a)).toBeCloseTo(0.0345, 9);
      expect(worst(cut, b)).toBeCloseTo(0.0345, 9);
      expect(worst(cut, a - 1e-5)).toBeGreaterThan(0.0345);
      expect(worst(cut, b + 1e-5)).toBeGreaterThan(0.0345);
    }
    for (let i = 1; i < out.union.length; i++) {
      const d = (out.union[i - 1][1] + out.union[i][0]) / 2;
      for (let j = 85; j <= 99; j++)
        expect(worst(j / 16, d)).toBeGreaterThan(0.0345);
    }
    expect(
      pinTravel(
        job,
        point,
        { ...r, tolerance: 0.11 },
        errors,
        [-0.5, 0.5],
        0.125,
      ).union,
    ).toEqual([[-0.5, 0.5]]);
    expect(
      pinTravel(job, point, { ...r, tolerance: 0 }, errors, [-0.5, 0.5], 0)
        .nearest,
    ).toBeNull();
    expect(
      pinTravel(
        job,
        point,
        { ...r, tolerance: 0 },
        { connector: 0, outlet: 0, turn: 0 },
        [0, 0],
        0,
      ).nearest!.shift,
    ).toBeCloseTo(0);
    expect(() => pinTravel(job, point, r, errors, [-15, 0], 0)).toThrow(/peak/);
    expect(() =>
      pinTravel(job, point, { ...r, axis: [0, 1, 0] }, errors, [0, 1], 0),
    ).toThrow(/peak/);
  }
});
