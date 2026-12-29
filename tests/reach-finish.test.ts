import { it, expect } from "vitest";
import { finish, finishWindow, finishCut } from "../src/reach/finish";
import { read } from "../src/reach/session";
import { heldRegion } from "../src/reach/held-cuts";
import { replay } from "./reach/reference";
import sample from "../examples/finish.json";
const q = sample.commands[0].request,
  s = read(JSON.stringify(sample.start));
const errors = { turn: 0, connector: 0, outlet: 0 };
it.each([22.5, 45] as const)(
  "solves a real socket from either lock at %s",
  (angle) => {
    for (const last of ["installed", "pin"] as const) {
      const pose = { ...s.pose, angle, roll: -11, turn: 75, trap: 30 };
      const start = { ...s, pose, locks: { ...s.locks, last } };
      const v = replay(pose),
        cut = 6.07813;
      const r = {
        ...q,
        minimumFall: undefined,
        axis: v.slice(3),
        point: v.slice(0, 3).map((x, i) => x + (cut - 0.75) * v[i + 3]),
        tolerance: 0,
        errors,
      };
      const exact = finish(start, r);
      expect(exact.range.marks).toEqual([]);
      expect(exact.plan!.cut).toBeCloseTo(cut, 10);
      expect(exact.plan!.next.locks).toEqual(start.locks);
      expect({ ...exact.plan!.next.pose, tail: null }).toEqual(pose);
      const check = { ...r, tolerance: 0.08, errors: q.errors };
      const range = finishWindow(start, check);
      expect(range.span).not.toBeNull();
      for (const b of range.span!) {
        const end = finish(start, check, b).plan!;
        expect(end.worst.miss).toBeCloseTo(0.08, 9);
        for (const dc of [-0.01, 0.01])
          for (const dl of [-0.01, 0.01])
            for (let i = -25; i <= 25; i++) {
              const w = replay({
                ...pose,
                gap: pose.gap + dc,
                turn: pose.turn + i * 0.01,
              });
              const dist = Math.hypot(
                ...w
                  .slice(0, 3)
                  .map((x, k) => x + (b + dl - 0.75) * w[k + 3] - r.point[k]),
              );
              expect(dist).toBeLessThanOrEqual(0.08 + 1e-10);
            }
      }
    }
  },
);
it("keeps the old outlet and rejects a stale source or a false mark", () => {
  const r = finish(s, q);
  expect(r.range.span![0]).toBeCloseTo(6.98731314264, 9);
  expect(r.plan!.cut).toBe(7);
  const c = r.plan!.replay.commands[0];
  expect(finishCut(s, c).next).toEqual(r.plan!.next);
  const prior = finish(r.plan!.next, q);
  expect(prior.range.keep).toBe(true);
  expect(prior.plan!.next).toEqual(r.plan!.next);
  expect(() => finishCut(r.plan!.next, c)).toThrow();
  expect(() => finishCut(s, { ...c, cut: 7.013 })).toThrow();
  expect(() =>
    finishCut(s, { ...c, request: { ...q, degrees: 0.01 } }),
  ).toThrow();
  expect(() =>
    finishCut({ ...s, locks: { ...s.locks, tail: "pin" } }, c),
  ).toThrow();
  expect(() =>
    finishWindow({ ...s, locks: { ...s.locks, tail: "installed" } }, q),
  ).toThrow();
});
it("measures uncertainty around a stationary elbow even if the nominal grade passes", () => {
  expect(finishWindow(s, { ...q, degrees: 0.05 }).reason).toMatch(/direction/);
  expect(
    finishWindow(s, { ...q, minimumFall: 2.15, errors }).reason,
  ).toBeNull();
  expect(finishWindow(s, { ...q, minimumFall: 2.15 }).reason).toMatch(/Fall/);
  expect(finishWindow(s, { ...q, maxConnector: 4.5625 }).reason).toMatch(
    /stock/,
  );
  expect(finishWindow(s, { ...q, tolerance: 0.005 }).span).toBeNull();
});
it("rejects the lateral target that a loose elbow can hit", () => {
  const v = replay({ ...s.pose, turn: 43 });
  const point = v.slice(0, 3).map((x, i) => x + 5 * v[i + 3]);
  const r = { ...q, point, axis: v.slice(3), degrees: 30 };
  expect(finishWindow(s, r).reason).toMatch(/line/);
  const loose = {
    ...s,
    pose: { ...s.pose, tail: 5 },
    locks: { ...s.locks, last: "free" as const, pipe: "pin" as const },
  };
  expect(heldRegion(loose, point, r, r.errors).span).not.toBeNull();
  expect(() => finishWindow(loose, r)).toThrow();
});
