import { it, expect } from "vitest";
import data from "../examples/common-window.json";
import { commonWindow, commonCutAt } from "../src/reach/common-window";
import { sharedMark } from "../src/reach/shared-mark";
import { finishCut } from "../src/reach/finish";
import { read, apply, type Session } from "../src/reach/session";
import { replay } from "./reach/reference";
const s = read(JSON.stringify(data.start)),
  ends = data.commands[0].ends;
function goal(job: Session, turn: number, cut: number, tolerance = 0.0345) {
  const v = replay({ ...job.pose, turn });
  return {
    ...ends[0],
    tolerance,
    point: v.slice(0, 3).map((n, i) => n + (cut - 0.75) * v[i + 3]),
    axis: v.slice(3),
  };
}
it("separates the bend projection, the common cut projection and the specific cut", () => {
  const r = commonWindow(s, ends),
    p = r.plan!;
  expect(r.turns).toHaveLength(1);
  expect(r.turns[0][0]).toBeCloseTo(60.043430874, 8);
  expect(r.turns[0][1]).toBeCloseTo(60.15694699, 8);
  expect(p.span[0]).toBeCloseTo(7.02680514, 7);
  expect(p.span[1]).toBeCloseTo(7.02718323, 7);
  expect(p.room).toBeCloseTo(0.0062133848, 7);
  expect(sharedMark(s, ends, 128).plan).toBeNull();
  for (const t of r.turns.flat()) {
    const slice = commonCutAt(s, ends, t)!;
    expect(slice[1] - slice[0]).toBeCloseTo(0, 8);
    expect(commonWindow(s, ends, t).plan!.turn).toBe(t);
  }
  for (const branch of p.plans) {
    const [place, pin, cut] = branch.replay.commands;
    if (
      place.type !== "place" ||
      pin.type !== "lock" ||
      cut.type !== "finishCut"
    )
      throw Error("unexpected replay");
    const job = finishCut(apply(apply(s, place), pin), cut).next;
    expect(job).toEqual(p.plans[0].next);
    expect(job.locks.pipe).toBe("installed");
    expect(job.pose.gap).toBe(s.pose.gap);
  }
});
it("a mark missed at the projected center can work at another angle", () => {
  const qs = [goal(s, 60, 7.02), goal(s, 60.2, 7.04)];
  const p = commonWindow(s, qs).plan!,
    other = sharedMark(s, qs, 128).plan!;
  expect(p.span[1]).toBeLessThan(other.same);
  expect(other.same).toBe(7.03125);
  expect(other.turn).toBeCloseTo(60.059051, 6);
  expect(commonCutAt(s, qs, other.turn)![1]).toBeGreaterThan(other.same);
});
it.each([22.5, 45] as const)(
  "checks both saw extremes, direction and roll against direct walks at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    for (const center of [60, 179.97]) {
      const radius = angle === 45 ? 0.062 : 0.0355;
      const qs = [
        goal(job, center, 7.021, radius),
        {
          ...goal(job, center + 0.16, 7.041, radius),
          errors: { connector: 0.008, outlet: 0.012, turn: 0.22 },
        },
      ];
      const r = commonWindow(job, qs);
      expect(r.plan).not.toBeNull();
      for (let i = -150; i < 160; i++) {
        const turn = ((center + i * 0.01 + 540) % 360) - 180;
        const span = commonCutAt(job, qs, turn);
        expect(r.turns.some(([a, b]) => a <= turn && turn <= b)).toBe(!!span);
        if (!span) continue;
        for (const cut of span)
          for (const q of qs)
            for (const dc of [-1, 1])
              for (const dt of [-1, 0, 1])
                for (const dl of [-1, 1]) {
                  const v = replay({
                    ...job.pose,
                    turn: turn + dt * q.errors.turn,
                    gap: job.pose.gap + dc * q.errors.connector,
                  });
                  const miss = Math.hypot(
                    ...q.point.map(
                      (x, j) =>
                        x -
                        v[j] -
                        (cut + dl * q.errors.outlet - 0.75) * v[j + 3],
                    ),
                  );
                  if (
                    miss > q.tolerance + 1e-9 ||
                    q.axis.reduce((t, x, j) => t + x * v[j + 3], 0) <
                      Math.cos((q.degrees * Math.PI) / 180) - 1e-12 ||
                    v[5] > -0.25 / Math.hypot(12, 0.25)
                  )
                    throw Error("Corner failed");
                }
      }
    }
  },
);
it("retains coincident stock contact and the wrap and excludes disjoint stock", () => {
  const a = { ...goal(s, 179.98, 7, 0.07), maxCut: 7.01 };
  const b = { ...goal(s, 180.02, 7, 0.07), minCut: 6.99 };
  const p = commonWindow(s, [a, b], 179.99).plan!;
  expect(p.span).toEqual([7, 7]);
  expect(p.room).toBeGreaterThan(0.4);
  expect(commonWindow(s, [a, { ...b, minCut: 6.995 }]).plan).toBeNull();
  expect(commonWindow(s, [a, goal(s, 180, 7.5)]).plan).toBeNull();
  expect(() => commonWindow(s, [a, b], 181)).toThrow();
});
it("retains the unique tangent of two tip spheres and distinguishes either side", () => {
  const at = (radius: number) =>
    commonWindow(
      s,
      [6.97, 7.03].map((cut) => ({
        ...goal(s, 60, cut, radius),
        errors: { connector: 0, outlet: 0, turn: 0 },
      })),
    );
  const r = at(0.03);
  expect(r.turns).toHaveLength(1);
  for (const x of r.turns[0]) expect(x).toBeCloseTo(60, 7);
  expect(r.plan!.same).toBeCloseTo(7, 10);
  expect(at(0.03 - 1e-7).plan).toBeNull();
  const [a, b] = at(0.03 + 1e-7).turns[0];
  expect(b - a).toBeGreaterThan(0.003);
});
