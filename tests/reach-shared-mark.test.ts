import { it, expect } from "vitest";
import data from "../examples/shared-mark.json";
import { sharedMark } from "../src/reach/shared-mark";
import { sharedBend } from "../src/reach/shared-bend";
import { finishCut } from "../src/reach/finish";
import { read, apply } from "../src/reach/session";
import { replay } from "./reach/reference";
const s = read(JSON.stringify(data.start)),
  ends = data.commands[0].ends;
it("finds a joint choice missed by the two independent preferred cuts", () => {
  const before = sharedBend(s, ends, 16).plan!;
  expect(before.same).toBeNull();
  const r = sharedMark(s, ends, 16);
  expect(r.marks.map((x) => x.cut)).toEqual([7]);
  const p = r.plan!;
  expect(p.turn).toBeCloseTo(60.85437388, 7);
  expect(p.room).toBeCloseTo(0.13191248, 7);
  expect(p.plans[0].next).toEqual(p.plans[1].next);
  for (const v of p.plans) {
    const [a, b, c] = v.replay.commands;
    if (a.type !== "place" || b.type !== "lock" || c.type !== "finishCut")
      throw Error("wrong replay");
    const bare = apply(apply(s, a), b);
    expect(bare.pose.tail).toBeNull();
    expect(bare).toEqual(p.locked);
    expect(finishCut(bare, c).next).toEqual(v.next);
    expect(v.next.pose.gap).toBe(s.pose.gap);
    expect(v.next.locks.pipe).toBe("installed");
  }
});
it("matches independent forward walks through all error corners over local tape and dial samples", () => {
  const r = sharedMark(s, ends, 128);
  expect(r.marks.length).toBeGreaterThan(1);
  for (let k = -12; k <= 18; k++) {
    const cut = 7 + k / 128;
    const m = r.marks.find((x) => x.cut === cut);
    for (let i = -25; i <= 75; i++) {
      const turn = 60 + i / 50;
      const pass = ends.every((q) => {
        for (const dc of [-0.01, 0.01])
          for (const dt of [-0.25, 0, 0.25])
            for (const dl of [-0.01, 0.01]) {
              const v = replay({
                ...s.pose,
                turn: turn + dt,
                gap: s.pose.gap + dc,
              });
              const tipMiss = Math.hypot(
                ...q.point.map(
                  (x, j) => x - v[j] - (cut + dl - 0.75) * v[j + 3],
                ),
              );
              if (
                tipMiss > q.tolerance ||
                q.axis.reduce((t, x, j) => t + x * v[j + 3], 0) <
                  Math.cos((q.degrees * Math.PI) / 180) ||
                v[5] > -0.25 / Math.hypot(12, 0.25)
              )
                return false;
            }
        return true;
      });
      expect(m?.turns.some(([a, b]) => a <= turn && turn <= b) ?? false).toBe(
        pass,
      );
    }
  }
  const other = r.marks.find((x) => x.cut !== r.best)!;
  expect(sharedMark(s, ends, 128, other.cut).plan!.same).toBe(other.cut);
  expect(sharedMark(s, ends, 128, 7.5).plan).toBeNull();
});
it.each([45, 22.5] as const)(
  "combines seam-spanning windows for %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    const qs = [179.95, -179.95].map((turn) => {
      const v = replay({ ...job.pose, turn });
      return {
        ...ends[0],
        point: v.slice(0, 3).map((x, i) => x + 6.25 * v[i + 3]),
        axis: v.slice(3),
      };
    });
    const r = sharedMark(job, qs, 16);
    expect(r.marks[0].turns).toHaveLength(2);
    expect(Math.abs(r.plan!.turn)).toBeCloseTo(180);
    expect(r.plan!.same).toBe(7);
  },
);
it("distinguishes grid misses, fall, incompatible stock and held parts", () => {
  const q = ends[0];
  expect(sharedMark(s, [q, { ...q, minCut: 7.2 }], 16).failure).toMatch(/grid/);
  expect(sharedMark(s, [q, { ...q, minimumFall: 6 }], 16).plan).toBeNull();
  expect(
    sharedMark(
      s,
      ends.map((q) => ({ ...q, minCut: 7.001, maxCut: 7.055 })),
      16,
    ).plan,
  ).toBeNull();
  expect(() => sharedMark(s, ends, 3)).toThrow();
  expect(() =>
    sharedMark({ ...s, locks: { ...s.locks, last: "installed" } }, ends, 16),
  ).toThrow();
});
