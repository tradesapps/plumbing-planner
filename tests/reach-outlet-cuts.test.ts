import { it, expect } from "vitest";
import { fresh, apply } from "../src/reach/session";
import {
  outletCuts,
  checkOutletCut,
  useOutletCut,
} from "../src/reach/outlet-cuts";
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
it("finds all 14 marks when 4.25 misses, and rechecks the chosen rank and pin", () => {
  const s = start(),
    r = outletCuts(s, point);
  expect(r.currentPaths).toBe(0);
  expect(r.interval![0]).toBeCloseTo(4.3021086343, 8);
  expect(r.interval![1]).toBeCloseTo(5.159136052, 8);
  expect(r.marks).toEqual(Array.from({ length: 14 }, (_, i) => (69 + i) / 16));
  const held = useOutletCut(s, point, 4.3125, 2, "pipe");
  verify(held.pose, point);
  expect(held.locks.pipe).toBe("pin");
  const result = outletCuts(held, point);
  expect(result.interval).toEqual([4.3125, 4.3125]);
  expect(result.marks).toEqual([4.3125]);
  expect(() => useOutletCut(held, point, 4.375, 1)).toThrow();
  expect(() => useOutletCut(s, point, 4.25, 1)).toThrow();
  expect(() => useOutletCut(s, point, 4.3125, 5)).toThrow();
  expect(s).toEqual(start());
});
for (const angle of [22.5, 45] as const)
  it(
    "brackets independently planted cuts and verifies both ends at " + angle,
    () => {
      let max = 0,
        checks = 0;
      for (let i = 0; i < 100; i++) {
        const s = start();
        s.pose = {
          ...s.pose,
          angle,
          lead: 0.75 + (i % 9) * 0.473,
          tail: i % 3 === 0 ? null : 1.31 + (i % 17) * 0.81,
        };
        const planted = {
          ...s.pose,
          trap: ((i * 92.39) % 360) - 180,
          roll: ((i * 35.91) % 360) - 180,
          turn: i % 7 === 0 ? 0 : ((i * 51.39) % 360) - 180,
          gap: i === 1 ? 12 : (i * 1.913) % 12,
        };
        const q = independent(planted),
          r = outletCuts(s, q);
        if (!r.interval) throw Error(JSON.stringify({ i, planted, q, r }));
        const [lo, hi] = r.interval;
        expect(lo).toBeLessThanOrEqual(planted.gap + 1.5 + 1e-8);
        expect(hi).toBeGreaterThanOrEqual(planted.gap + 1.5 - 1e-8);
        for (const cut of [lo, (lo + hi) / 2, hi, ...r.marks]) {
          const rows = checkOutletCut(s, q, cut).options;
          if (!rows.length) throw Error("No placement at " + cut);
          for (const row of rows) {
            max = Math.max(max, verify(row.pose, q));
            checks++;
          }
        }
        for (const cut of [lo - 0.0001, hi + 0.0001])
          if (cut >= 1.5 && cut <= 13.5)
            expect(checkOutletCut(s, q, cut).options).toHaveLength(0);
        s.pose.trap = planted.trap;
        s.locks.trap = "installed";
        const one = outletCuts(s, q);
        if (!one.interval) throw Error(JSON.stringify({ i, planted, q, one }));
        expect(one.interval[0]).toBeCloseTo(planted.gap + 1.5, 8);
        expect(one.interval[0]).toBe(one.interval[1]);
        const a = useOutletCut(s, q, one.interval[0], 1);
        expect(a.pose.trap).toBe(planted.trap);
        expect(a.locks.trap).toBe("installed");
        verify(a.pose, q);
      }
      console.log({ angle, max, checks });
    },
  );
it("allows an off-tape singleton for a held first and reports a held miss", () => {
  const s = start();
  s.locks.first = "installed";
  const p = { ...s.pose, gap: 3.0188, turn: 64.001 };
  const q = independent(p);
  const r = outletCuts(s, q);
  expect(r.interval![0]).toBeCloseTo(4.5188, 9);
  expect(r.marks).toEqual([]);
  const chosen = useOutletCut(s, q, r.interval![0], 1);
  expect(chosen.pose.roll).toBe(s.pose.roll);
  verify(chosen.pose, q);
  s.pose.roll += 0.02;
  expect(outletCuts(s, q).status).toBe("held");
  expect(outletCuts(start(), [0, 0, 1.75]).interval).toBeNull();
  expect(outletCuts(start(), [30, 30, -50]).interval).toBeNull();
  expect(() => outletCuts(s, [NaN, 0, 0])).toThrow();
  expect(() => checkOutletCut(s, q, Infinity)).toThrow();
});
