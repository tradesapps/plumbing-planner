import { it, expect } from "vitest";
import { fresh, apply } from "../src/reach/session";
import { inletCuts, withInlet, useInletCut } from "../src/reach/inlet-cuts";
import type { Pose } from "../src/reach/model";
import { replay } from "./reach/reference";

const start = () =>
  apply(fresh(), { type: "place", change: { trap: 0, lead: 1, gap: 2.75 } });
const point = [17, 2, -4.5];
function independent(p: Pose) {
  const q = replay(p),
    a = (p.trap! * Math.PI) / 180;
  return q
    .slice(0, 3)
    .map(
      (x, i) =>
        x +
        (p.tail ?? 0) * q[i + 3] +
        ((p.lead ?? 1) - 1) * [Math.cos(a), Math.sin(a), 0][i],
    );
}
function verify(p: Pose, xyz: number[]) {
  const q = independent(p);
  const diff = Math.hypot(...q.map((x, i) => x - xyz[i]));
  if (diff > 1e-7) throw Error("Replay error " + diff);
  return diff;
}
import { envelope } from "../src/reach/envelope";
it("preserves the piece and solves a missed point by the inlet instead", () => {
  const s = start(),
    a = inletCuts(s, point);
  expect(a.currentPaths).toBe(0);
  expect(a.interval![0]).toBeCloseTo(2.57121729897648, 9);
  expect(a.interval![1]).toBeCloseTo(3.442540462498, 9);
  expect(a.marks).toHaveLength(14);
  const fit = useInletCut(s, point, 2.625, 1, "lead");
  expect(fit.pose.gap).toBe(s.pose.gap);
  expect(fit.locks.lead).toBe("pin");
  verify(fit.pose, point);
  expect(inletCuts(fit, point).interval).toEqual([2.625, 2.625]);
  expect(() => withInlet(fit, 2.75)).toThrow();
  expect(() => withInlet(s, 1.5)).toThrow();
  expect(() => withInlet(s, 37.51)).toThrow();
});
for (const angle of [22.5, 45] as const)
  it("brackets known cuts and solves one fixed heading at " + angle, () => {
    let open = 0;
    for (let i = 0; i < 80; i++) {
      const s = start();
      s.pose = {
        ...s.pose,
        angle,
        gap: (i * 1.4) % 12,
        tail: i % 3 === 0 ? null : 0.3 + (i % 15) * 0.61,
      };
      const p = {
        ...s.pose,
        trap: ((i * 37.33) % 360) - 180,
        roll: ((i * 12.34) % 360) - 180,
        turn: ((i * 48.321) % 360) - 180,
        lead: i === 0 ? 36 : i % 4 === 0 ? 0.01 : 1 + (i % 12) * 0.623,
      };
      const xyz = independent(p),
        r = inletCuts(s, xyz);
      if (!r.interval) throw Error(JSON.stringify({ i, p, r }));
      const [lo, hi] = r.interval;
      if (r.openLow) open++;
      expect(lo).toBeLessThanOrEqual(p.lead + 1.5 + 1e-8);
      expect(hi).toBeGreaterThanOrEqual(p.lead + 1.5 - 1e-8);
      for (const cut of [r.openLow ? (lo + hi) / 2 : lo, hi, ...r.marks]) {
        const a = useInletCut(s, xyz, cut, 1);
        verify(a.pose, xyz);
        expect(a.pose.gap).toBe(p.gap);
        expect(a.pose.tail).toBe(p.tail);
      }
      for (const cut of [lo - 0.0001, hi + 0.0001])
        if (cut > 1.5 && cut <= 37.5)
          expect(envelope(withInlet(s, cut), xyz).options).toHaveLength(0);
      s.pose.trap = p.trap;
      s.locks.trap = "installed";
      const one = inletCuts(s, xyz);
      if (!one.interval) throw Error(JSON.stringify({ i, p, one }));
      expect(one.interval[0]).toBeCloseTo(p.lead + 1.5, 8);
      expect(one.interval[1]).toBe(one.interval[0]);
      const fit = useInletCut(s, xyz, one.interval[0], 1);
      verify(fit.pose, xyz);
      expect(fit.pose.trap).toBe(p.trap);
    }
    expect(open).toBeGreaterThan(0);
  });
