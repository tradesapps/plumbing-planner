import { it, expect } from "vitest";
import { correctAxis } from "../src/reach/correct-axis";
import { labPair } from "../src/reach/lab-pair";
import { placeOutlet } from "../src/reach/outlet-proposal";
import sample from "../examples/lab-pair.json";
import { replay } from "./reach/reference";
const q = sample.commands[0],
  s = labPair(JSON.stringify(sample.start), q, 1).accepted;
const options = {
  axisIndex: 1,
  travel: 0.25,
  resolution: 0.00001,
  budget: 256,
  reuse: false,
};
it.each([22.5, 45] as const)(
  "brackets exact sphere intersections from both directions at %s",
  (angle) => {
    const pose = { ...s.pose, angle };
    const v = replay({ ...pose, turn: 52 });
    const p = v.slice(0, 3).map((n, i) => n + pose.tail! * v[i + 3]);
    const job = {
      ...s,
      pose,
      locks: { ...s.locks, pipe: "installed" as const },
      outlet: [...p, ...v.slice(3)],
    };
    const limits = {
      ...q,
      degrees: 0,
      tolerance: 0.05,
      errors: { connector: 0, outlet: 0, turn: 0 },
    };
    for (const axisIndex of [0, 1, 2])
      for (const sign of [-1, 1]) {
        const shift = [0, 0, 0];
        shift[axisIndex] = sign * 0.12;
        shift[(axisIndex + 1) % 3] = 0.03;
        // Fixed axis and two fixed cuts give one tip. A 3-4-5 section
        // through the sphere leaves exactly 0.04 inch of axial travel.
        const t = correctAxis(job, limits, shift, {
          ...options,
          axisIndex,
          reuse: true,
        });
        expect(t.status).toBe("bounded");
        expect(t.lower!).toBeLessThanOrEqual(0.08 + 1e-9);
        expect(t.distance!).toBeGreaterThanOrEqual(0.08 - 1e-9);
        expect(t.uncertainty!).toBeLessThanOrEqual(options.resolution);
        const b = t.best!;
        expect(Math.sign(b.adjust)).toBe(-sign);
        expect(b.plan.state.locks.pipe).toBe("installed");
        expect(b.plan.keep).toBe(true);
        expect(b.goal).toEqual(p.map((x, i) => x + b.shift[i]));
        for (let i = 0; i < 3; i++)
          if (i !== axisIndex) expect(b.shift[i]).toBe(shift[i]);
        expect(
          Math.hypot(...p.map((x, i) => x - b.goal[i])),
        ).toBeLessThanOrEqual(0.05 + 1e-9);
        const absent = correctAxis(job, limits, shift, {
          ...options,
          axisIndex,
          reuse: true,
          travel: 0.079,
        });
        expect(absent.status).toBe("excluded");
      }
  },
);
it("keeps the witnessed boundary and honest uncertainty on cutoff", () => {
  const shift = [0.25, 0, 0];
  const t = correctAxis(s, q, shift, { ...options, axisIndex: 0, budget: 2 });
  expect(t.status).toBe("budget exhausted");
  expect(t.trials).toBe(2);
  expect(t.best!.adjust).toBe(-0.25);
  expect(t.uncertainty!).toBeGreaterThan(0.01);
  expect(correctAxis(s, q, shift, { ...options, budget: 1 })).toMatchObject({
    best: null,
    trials: 1,
    status: "budget exhausted",
  });
  expect(correctAxis(s, q, shift, { ...options, reuse: true }).status).toBe(
    "excluded",
  );
  expect(correctAxis(s, { ...q, minimumFall: 10 }, shift, options).status).toBe(
    "blocked",
  );
  expect(correctAxis(s, q, [0, 0, 0], options)).toMatchObject({
    distance: 0,
    status: "bounded",
    trials: 1,
  });
});
it("replays the closest alternative and checks all saw and roll corners independently", () => {
  for (const axisIndex of [0, 1, 2]) {
    const ans = correctAxis(s, q, [0.25, 0, 0], { ...options, axisIndex });
    expect(ans.status).toBe("bounded");
    expect(ans.trials).toBeLessThanOrEqual(options.budget);
    const best = ans.best!,
      end = best.plan.replay.commands.reduce(placeOutlet, s);
    expect(end.pose.gap).toBe(s.pose.gap);
    expect(end).toEqual(best.plan.state);
    for (const dc of [-0.01, 0.01])
      for (const dt of [-0.25, 0.25])
        for (const dl of [-0.01, 0.01]) {
          const v = replay({
            ...end.pose,
            gap: s.pose.gap + dc,
            turn: end.pose.turn + dt,
          });
          const miss = Math.hypot(
            ...v
              .slice(0, 3)
              .map(
                (x, i) => x + (end.pose.tail! + dl) * v[i + 3] - best.goal[i],
              ),
          );
          expect(miss).toBeLessThanOrEqual(q.tolerance + 1e-9);
        }
  }
});
it("retains an isolated zero-radius solution at the limit of travel", () => {
  const tip = replay(s.pose);
  const point = tip.slice(0, 3).map((x, i) => x + s.pose.tail! * tip[i + 3]);
  const t = correctAxis(
    { ...s, outlet: [...point, ...tip.slice(3)] },
    {
      ...q,
      degrees: 0,
      tolerance: 0,
      errors: { turn: 0, connector: 0, outlet: 0 },
    },
    [0.25, 0, 0],
    { ...options, axisIndex: 0, reuse: true },
  );
  expect(t.status).toBe("bounded");
  expect(t.best!.adjust).toBe(-0.25);
  expect(t.lower).toBeCloseTo(0.25, 7);
});
