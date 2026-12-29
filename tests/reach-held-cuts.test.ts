import { it, expect } from "vitest";
import { replayWalk, fineOutlet, shiftOutlet } from "../src/reach/pin-walk";
import { heldCuts } from "../src/reach/held-cuts";
import { replay } from "./reach/reference";
import { placeOutlet } from "../src/reach/outlet-proposal";
const { s } = replayWalk([1]);
it("holds the target through preview, acceptance and replay for all recovered stops", () => {
  const counts: Record<string, number> = {};
  for (let i = -96; i <= 128; i++) {
    const trial = shiftOutlet(s, i),
      alt = fineOutlet(s, i);
    const label = trial.cmd ? "16" : alt ? String(alt.denominator) : "none";
    counts[label] = (counts[label] ?? 0) + 1;
    if (!alt) continue;
    expect(alt.cmd.point).toEqual(trial.point);
    expect(alt.cmd.held?.connector).toBe(4.5);
    expect(replayWalk([1, i], true).s).toEqual(placeOutlet(s, alt.cmd));
  }
  expect(counts).toEqual({ 16: 95, 32: 95, 64: 1, none: 34 });
  expect(fineOutlet(s, 1)!.cut).toBe(5.84375);
  expect(() => replayWalk([1, 8], true)).toThrow();
});
it("independently checks both ends and just outside for each elbow pair and off-axis targets", () => {
  for (const angle of [22.5, 45] as const) {
    const job = { ...s, pose: { ...s.pose, angle, turn: 67.23, roll: 5 } };
    const xyz = (cut: number, t: number, dc = 0) => {
      const z = replay({ ...job.pose, turn: t, gap: 3 + dc });
      return z.slice(0, 3).map((v, i) => v + z[i + 3] * (cut - 0.75));
    };
    const p = xyz(6.01, 69.14);
    const r = {
      axis: replay(job.pose).slice(3),
      degrees: 0.5,
      minimumFall: 0.25,
      minConnector: 2,
      maxConnector: 7,
      minCut: 2,
      maxCut: 9,
      tolerance: 0.2,
    };
    const e = { connector: 0.01, outlet: 0.02, turn: 0.3 };
    const x = heldCuts(job, p, r, e),
      t = x.midpoint!.pose.turn;
    expect(t).toBeGreaterThan(67.23);
    expect(t).toBeLessThan(69.14);
    const worst = (cut: number) => {
      let d = 0;
      for (const u of [-0.01, 0.01])
        for (const v of [-0.02, 0.02])
          for (let i = -30; i <= 30; i++) {
            const a = xyz(cut + v, t + i / 100, u);
            d = Math.max(d, Math.hypot(...p.map((z, j) => z - a[j])));
          }
      return d;
    };
    const [lo, hi] = x.span!;
    expect(worst(lo)).toBeCloseTo(0.2, 9);
    expect(worst(hi)).toBeCloseTo(0.2, 9);
    expect(worst(lo - 0.00001)).toBeGreaterThan(0.2);
    expect(worst(hi + 0.00001)).toBeGreaterThan(0.2);
    const center = x.midpoint!.cut;
    const single = heldCuts(
      job,
      p,
      { ...r, minCut: center - 0.02, maxCut: center + 0.02 },
      e,
    );
    expect(single.span![0]).toBeCloseTo(center, 10);
    expect(single.span![1]).toBeCloseTo(center, 10);
    expect(single.denominator).toBeNull();
    expect(single.choice!.range.covered).toBe(true);
    expect(
      heldCuts(job, p, { ...r, minCut: center, maxCut: center }, e).span,
    ).toBeNull();
    expect(heldCuts(job, p, { ...r, tolerance: 0.01 }, e).span).toBeNull();
  }
});
