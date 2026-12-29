import { expect, it } from "vitest";
import { exitMarks, useExitMarks } from "../src/reach/exit-marks";
import { exitFamilies } from "../src/reach/exit-families";
import { apply, fresh } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import { type Pose } from "../src/reach/model";
import ex from "../examples/exit-marks.json";
const job = () =>
  apply(fresh(), {
    type: "place",
    change: { trap: 0, lead: 1, gap: 2.75, angle: 22.5 },
  });
const target = targetFrom(ex.commands[1].target!);
function end(p: Pose) {
  const q = replay(p),
    a = (p.trap! * Math.PI) / 180;
  q[0] += (p.lead! - 1) * Math.cos(a);
  q[1] += (p.lead! - 1) * Math.sin(a);
  for (let i = 0; i < 3; i++) q[i] += (p.tail ?? 0) * q[i + 3];
  return targetFrom(q);
}
it("reduces miss and requires an explicit covering tolerance", () => {
  const s = job(),
    r = exitMarks(s, target, 1);
  expect(r.status).toBe("measured");
  expect(r.domain).toBe(111168);
  expect(r.checked).toBeLessThanOrEqual(386);
  expect(r.baseline!.miss).toBeCloseTo(0.05198198595, 9);
  expect(r.best!.miss).toBeCloseTo(0.0151910626, 9);
  expect(r.best!.degrees).toBeLessThan(1e-9);
  expect(r.best!.inlet).toBe(2.5625);
  expect(r.best!.connector).toBe(4.25);
  expect(() => useExitMarks(s, target, 1, {})).toThrow();
  expect(() => useExitMarks(s, target, 1, { tolerance: 0.015 })).toThrow();
  const saved = useExitMarks(s, target, 1, { tolerance: 1 / 32 }, "pipe");
  expect(saved.locks.pipe).toBe("pin");
  expect(end(saved.pose).point.distanceTo(target.point)).toBeCloseTo(
    r.best!.miss,
    10,
  );
  expect(s).toEqual(job());
});
for (const angle of [22.5, 45] as const)
  it("matches full independent tape enumeration at " + angle, () => {
    const s = job();
    s.pose.angle = angle;
    s.pose.tail = 2.57;
    const p = {
      ...s.pose,
      trap: 158.44,
      lead: 1.03125,
      gap: 4.838,
      roll: 34.91,
      turn: -92.61,
    };
    const t = end(p);
    const rank =
      exitFamilies(s, t).choices.findIndex(
        (v) => v.pose.angle === angle && Math.abs(v.pose.gap - p.gap) < 1e-6,
      ) + 1;
    for (const limits of [{}, { maxInlet: 2.6, maxConnector: 6.25 }]) {
      const r = exitMarks(s, t, rank, limits);
      let count = 0,
        best = Infinity;
      for (let i = 25; i <= 16 * (limits.maxInlet ?? 37.5); i++)
        for (let j = 24; j <= 16 * (limits.maxConnector ?? 13.5); j++) {
          count++;
          const q = end({ ...p, lead: i / 16 - 1.5, gap: j / 16 - 1.5 });
          best = Math.min(best, q.point.distanceTo(t.point));
        }
      expect(count).toBe(r.domain);
      expect(r.best!.miss).toBeCloseTo(best, 9);
      expect(r.best!.pose.tail).toBe(p.tail);
    }
  });
it("preserves off-grid installed lengths, even at a tie, and refuses unavailable stock", () => {
  const s = job();
  s.pose.lead = 1.123456;
  s.pose.gap = 2.78125;
  s.locks.lead = "installed";
  const t = end(s.pose);
  const r = exitMarks(s, t, 1);
  expect(r.best!.pose.lead).toBe(s.pose.lead);
  expect(r.best!.miss).toBeCloseTo(1 / 32, 10);
  expect(exitMarks(s, t, 1, { maxInlet: 2.6 }).status).toBe("empty");
  s.locks.pipe = "installed";
  const held = exitMarks(s, t, 1);
  expect(held.domain).toBe(1);
  expect(held.best!.pose.gap).toBe(s.pose.gap);
  expect(held.best!.miss).toBeLessThan(1e-9);
  expect(() => exitMarks(s, t, 1, { maxConnector: -1 })).toThrow();
  expect(() => exitMarks(s, t, 0)).toThrow();
});
