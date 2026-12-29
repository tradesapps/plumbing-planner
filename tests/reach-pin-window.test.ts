import { it, expect } from "vitest";
import { read, apply } from "../src/reach/session";
import { finishWindow, finishCut, finish } from "../src/reach/finish";
import { pinWindow } from "../src/reach/pin-window";
import { replay } from "./reach/reference";
import sample from "../examples/pin-window.json";
const q = sample.commands[0].request,
  s = read(JSON.stringify(sample.start));
const errors = { connector: 0, turn: 0, outlet: 0 };
it.each([22.5, 45] as const)(
  "recovers a singleton off-grid setting without touching the bare outlet at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle, roll: 7.14, trap: -18 } };
    const tip = replay({ ...job.pose, turn: 51.23456 });
    const r = {
      ...q,
      axis: tip.slice(3),
      point: tip.slice(0, 3).map((x, i) => x + 4.56789 * tip[i + 3]),
      tolerance: 0,
      errors,
      minimumFall: undefined,
    };
    const t = pinWindow(job, r);
    expect(t.plan!.turn).toBeCloseTo(51.23456, 7);
    expect(t.common).toBeCloseTo(5.31789, 9);
    expect(t.plan!.locked.pose.tail).toBeNull();
    expect(t.plan!.locked.locks.last).toBe("pin");
    expect(t.plan!.next.locks.pipe).toBe("installed");
    expect(t.plan!.next.pose.gap).toBe(s.pose.gap);
  },
);
it.each([22.5, 45] as const)(
  "matches held intervals and direct uncertainty samples at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    for (const turn of [60.161, 179.977, -100.234]) {
      const z = replay({ ...job.pose, turn });
      const r = {
        ...q,
        axis: z.slice(3),
        point: z.slice(0, 3).map((x, i) => x + 6.25 * z[i + 3]),
        tolerance: 0.062,
        errors: { ...q.errors, turn: 0.173 },
      };
      const t = pinWindow(job, r);
      expect(t.plan).not.toBeNull();
      if (turn > 179) expect(t.turns.length).toBe(2);
      const include = (b: number) =>
        t.turns.some(([lo, hi]) => b >= lo - 1e-10 && b <= hi + 1e-10);
      for (const b of [
        ...Array.from(
          { length: 161 },
          (_, i) => ((turn + 540 + 0.025 * (i - 80)) % 360) - 180,
        ),
        ...t.turns.flatMap(([lo, hi]) => [lo, hi, (lo + hi) / 2]),
      ]) {
        const locked = {
          ...t.plan!.locked,
          pose: { ...t.plan!.locked.pose, turn: b },
        };
        const range = finishWindow(locked, r);
        expect(include(b)).toBe(!!range.span);
        if (!range.span) continue;
        expect(t.common!).toBeGreaterThanOrEqual(range.span[0] - 1e-9);
        expect(t.common!).toBeLessThanOrEqual(range.span[1] + 1e-9);
        for (const dc of [-0.01, 0.01])
          for (const dl of [-0.01, 0.01])
            for (const dt of [-0.173, 0, 0.173]) {
              const tip = replay({
                ...job.pose,
                gap: job.pose.gap + dc,
                turn: b + dt,
              });
              const miss = Math.hypot(
                ...tip
                  .slice(0, 3)
                  .map(
                    (x, i) =>
                      x + (t.common! - 0.75 + dl) * tip[i + 3] - r.point[i],
                  ),
              );
              expect(miss).toBeLessThanOrEqual(r.tolerance + 1e-9);
            }
      }
    }
  },
);
it("protects both original and new pins through replay and distinguishes a blocked target", () => {
  const t = pinWindow(s, q, 60);
  expect(t.turns[0][0]).toBeCloseTo(59.68343484, 7);
  expect(t.plan!.turn).toBe(60);
  expect(finish(t.plan!.locked, q).plan!.cut).toBe(7);
  const result = t.plan!.replay.commands.reduce(
    (st, c) => (c.type === "finishCut" ? finishCut(st, c).next : apply(st, c)),
    s,
  );
  expect(result).toEqual(t.plan!.next);
  expect(() => pinWindow(result, q)).toThrow();
  expect(pinWindow(s, { ...q, maxCut: 6 }).plan).toBeNull();
  expect(
    pinWindow(s, { ...q, point: q.point.map((x) => x + 4) }).plan,
  ).toBeNull();
  expect(pinWindow(s, { ...q, degrees: 0 }).plan).toBeNull();
});
