import { it, expect } from "vitest";
import sample from "../examples/lab-pair.json";
import { labPair } from "../src/reach/lab-pair";
import { retarget, moveAfterA, acceptMoved } from "../src/reach/retarget";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";
const raw = JSON.stringify(sample.start),
  q = sample.commands[0],
  a = labPair(raw, q, 1);
it("moves from remembered B each time and never accepts a miss", () => {
  const snapshot = JSON.stringify(a);
  const move = [-1.25, -0.32, 0.12];
  const good = moveAfterA(a, move);
  expect(good.plan?.keep).toBe(true);
  expect(good.plan?.outlet).toBe(5.75);
  expect(good.plan?.state.pose.turn).toBeCloseTo(43.398940685, 7);
  const miss = moveAfterA(a, [0.25, 0, 0]);
  expect(miss.plan).toBeNull();
  expect(() => acceptMoved(a, miss, raw)).toThrow(/Keep A/);
  expect(() => acceptMoved(a, good, null)).toThrow(/changed/);
  const next = moveAfterA(a, [-1.25, -0.33, 0.12]);
  expect(next.plan?.outlet).toBe(5.734375);
  expect(moveAfterA(a, move)).toEqual(good);
  const accepted = acceptMoved(a, next, raw);
  expect(
    accepted.steps.commands.reduce(placeOutlet, accepted.steps.start),
  ).toEqual(accepted.accepted);
  expect(accepted.accepted.outlet).toEqual(a.accepted.outlet);
  expect(accepted.accepted.pose.gap).toBe(a.accepted.pose.gap);
  expect(JSON.stringify(a)).toBe(snapshot);
  expect(() => acceptMoved(a, { ...next, shift: move }, raw)).toThrow(
    /changed/,
  );
});
it.each([22.5, 45] as const)(
  "replays shifted points with an installed off-grid connector at %s",
  (angle) => {
    const pose = { ...sample.start.pose, angle, turn: 60, gap: 3.0271 };
    const v = replay({ ...pose, turn: 51 });
    const original = v.slice(0, 3).map((x, i) => x + pose.tail * v[i + 3]);
    const source = JSON.stringify({
      ...sample.start,
      pose,
      locks: { ...sample.start.locks, pipe: "installed" },
      outlet: [...original, ...v.slice(3)],
    });
    const start = labPair(source, { ...q, tolerance: 0.06 }, 1);
    for (const depth of [0, 0.25, -0.5]) {
      const shift = v.slice(3).map((x) => x * depth);
      const trial = moveAfterA(start, shift);
      const accepted = acceptMoved(start, trial, source);
      const end = accepted.accepted.pose;
      expect(end.gap).toBe(pose.gap);
      expect(accepted.accepted.locks.pipe).toBe("installed");
      expect(trial.plan!.keep).toBe(depth === 0);
      for (const t of [-0.25, 0.25])
        for (const c of [-0.01, 0.01])
          for (const l of [-0.01, 0.01]) {
            const b = replay({ ...end, turn: end.turn + t, gap: end.gap + c });
            const delta = b
              .slice(0, 3)
              .map(
                (x, i) =>
                  x + (end.tail! + l) * b[i + 3] - original[i] - shift[i],
              );
            expect(Math.hypot(...delta)).toBeLessThanOrEqual(0.06 + 1e-10);
          }
    }
  },
);
it("rejects a loose link, a fixed turn and malformed offsets", () => {
  expect(() => retarget(a.steps.start, q, [0, 0, 0])).toThrow(/connector/);
  expect(() =>
    retarget(
      { ...a.accepted, locks: { ...a.accepted.locks, last: "pin" } },
      q,
      [0, 0, 0],
    ),
  ).toThrow(/elbow/);
  expect(() => moveAfterA(a, [NaN, 0, 0])).toThrow(/shifts/);
  expect(() => moveAfterA(labPair(raw, q, 0), [0, 0, 0])).toThrow(/Accept A/);
});
