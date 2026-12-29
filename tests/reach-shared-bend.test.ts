import { it, expect } from "vitest";
import data from "../examples/shared-bend.json";
import { read, apply, type Session } from "../src/reach/session";
import { finishCut, finishWindow } from "../src/reach/finish";
import { rollCenter, sharedBend } from "../src/reach/shared-bend";
import { replay } from "./reach/reference";
const s = read(JSON.stringify(data.start)),
  ends = data.commands[0].ends;
function goal(job: Session, turn: number, cut: number, tolerance = 0.0345) {
  const v = replay({ ...job.pose, turn });
  return {
    ...ends[0],
    axis: v.slice(3),
    point: v.slice(0, 3).map((x, i) => x + (cut - 0.75) * v[i + 3]),
    tolerance,
  };
}
it("preserves the bare pin for both alternate replays", () => {
  const r = sharedBend(s, ends, 16);
  const p = r.plan!;
  expect(p.turn).toBeCloseTo(60.21768243, 7);
  expect(p.room).toBeCloseTo(0.098504612, 7);
  expect(p.same).toBeNull();
  expect(p.plans.map((x) => x.cut)).toEqual([7, 7.5]);
  expect(p.locked.pose.tail).toBeNull();
  for (const b of p.plans) {
    const [step, pin, last] = b.replay.commands;
    if (
      step.type !== "place" ||
      pin.type !== "lock" ||
      last.type !== "finishCut"
    )
      throw Error("Unexpected command");
    const start = apply(apply(s, step), pin);
    expect(start).toEqual(p.locked);
    expect(finishCut(start, last).next).toEqual(b.next);
    expect(b.next.pose.gap).toBe(s.pose.gap);
    expect(b.next.locks.pipe).toBe("installed");
  }
});
it.each([22.5, 45] as const)(
  "matches both fixed-turn queries on and off the dial seam at %s",
  (angle) => {
    const a = { ...s, pose: { ...s.pose, angle } };
    for (const target of [60, 179.95]) {
      const qs = [goal(a, target, 7, 0.065), goal(a, target + 0.1, 7.5, 0.065)];
      for (const d of [16, undefined]) {
        const r = sharedBend(a, qs, d);
        expect(r.plan).not.toBeNull();
        if (target > 179) {
          expect(r.turns.length).toBe(2);
          expect(r.plan!.room).toBeGreaterThan(0.2);
          expect(Math.abs(r.plan!.turn)).toBeGreaterThan(179);
        }
        for (let i = -120; i <= 120; i++) {
          const turn = ((540 + target + i * 0.025) % 360) - 180;
          const job = { ...r.plan!.locked, pose: { ...a.pose, turn } };
          const yes = qs.every((q) => {
            const w = finishWindow(job, q);
            return d ? w.marks.some((x) => x.d === d) : !!w.span;
          });
          expect(r.turns.some(([x, y]) => turn >= x && turn <= y)).toBe(yes);
        }
      }
    }
  },
);
it("separates an individual grid failure from disjoint windows", () => {
  const q = [ends[0], goal(s, 60.4, 7.52)];
  expect(sharedBend(s, q, 16).failure).toMatch(/blocked/);
  expect(sharedBend(s, q).plan).not.toBeNull();
  expect(sharedBend(s, [ends[0], goal(s, 61, 7.5)], 16).failure).toMatch(
    /disjoint/,
  );
  expect(sharedBend(s, [ends[0], goal(s, 60.2, 7)], 16).plan!.same).toBe(7);
  expect(
    rollCenter([
      [-180, -179],
      [178, 180],
    ]),
  ).toEqual({ turn: 179.5, room: 1.5 });
  expect(rollCenter([[42, 42]])).toEqual({ turn: 42, room: 0 });
  expect(() => sharedBend(s, ends, 10)).toThrow();
});
