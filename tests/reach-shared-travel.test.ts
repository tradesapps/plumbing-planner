import { expect, it } from "vitest";
import sample from "../examples/shared-travel.json";
import { sharedTravel } from "../src/reach/shared-travel";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { sharedWalk } from "../src/reach/shared-walk";
import { read } from "../src/reach/session";
import { replay } from "./reach/reference";
const s = read(JSON.stringify(sample.start)),
  r = sample.commands[0],
  e = r.errors;
const result = sharedTravel(s, r.ends, r, e, [-0.045, 0.06], 0.03);
it("checks every slider stop and between-stop boundaries", () => {
  expect(result.grids.map((g) => g.pairs)).toEqual([2, 3, 12, 36]);
  for (let i = -45; i <= 60; i++) {
    const moved = sharedWalk(false, 0, "move", i);
    for (const g of result.grids) {
      expect(g.union.some(([l, h]) => i / 1000 >= l && i / 1000 <= h)).toBe(
        !!moved.same?.tape?.totals.find((t) => t.denominator === g.denominator)
          ?.count,
      );
    }
  }
  for (const g of result.grids) {
    const { shift, replay: cmd } = g.nearest!;
    expect(shift).toBeCloseTo(g.union[0][1], 10);
    const a = placeOutlet(s, cmd.commands[0]);
    const b = placeOutlet(a, cmd.commands[1]);
    expect({ ...a.pose, turn: b.pose.turn }).toEqual(b.pose);
    expect(a.locks.pipe).toBe("pin");
  }
  expect(result.grids[3].width).toBeCloseTo(0.04267568, 7);
}, 15000);
it.each([45, 22.5] as const)(
  "verifies independent target travel membership at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    const end = (c: number, l: number, t: number) => {
      const v = replay({ ...job.pose, gap: c - 1.5, turn: t });
      return {
        point: v.slice(0, 3).map((x, k) => x + (l - 0.75) * v[k + 3]),
        axis: v.slice(3),
      };
    };
    const targets = [end(4.53, 5.775, 45), end(4.54, 5.77, 65)];
    const limits = {
      ...r,
      tolerance: 0.046,
      minConnector: 4.44,
      maxConnector: 4.65,
      minCut: 5.64,
      maxCut: 5.88,
    };
    const direction = [
      Math.cos((angle * Math.PI) / 180),
      0,
      -Math.sin((angle * Math.PI) / 180),
    ];
    const m = sharedTravel(job, targets, limits, e, [-0.1, 0.1], -0.09);
    for (const g of m.grids) {
      const n = g.denominator;
      const plans: number[][][] = [];
      for (let i = Math.ceil(n * 4.45); i <= n * 4.64; i++)
        for (let j = Math.ceil(n * 5.65); j <= n * 5.87; j++) {
          const errors = [[], []] as number[][][];
          for (const dc of [-0.01, 0.01])
            for (const dl of [-0.01, 0.01])
              for (const dt of [-0.25, 0.25]) {
                for (const [k, t] of [45, 65].entries()) {
                  const v = end(i / n + dc, j / n + dl, t + dt).point;
                  errors[k].push(v.map((x, h) => x - targets[k].point[h]));
                }
              }
          if (errors[0].every((v) => Math.hypot(...v) <= limits.tolerance))
            plans.push(errors[1]);
        }
      const ok = (x: number) =>
        plans.some((plan) =>
          plan.every(
            (p) =>
              Math.hypot(...p.map((u, k) => u - direction[k] * x)) <=
              limits.tolerance + 1e-10,
          ),
        );
      for (let i = -99; i <= 99; i++) {
        const x = (i + 0.31) / 1000;
        expect(g.union.some(([a, b]) => x >= a && x <= b)).toEqual(ok(x));
      }
      for (const [a, b] of g.union) {
        expect(ok(a) && ok(b)).toBe(true);
        if (a > -0.1) expect(ok(a - 0.000001)).toBe(false);
        if (b < 0.1) expect(ok(b + 0.000001)).toBe(false);
      }
    }
  },
);
it("flags incomplete coverage and keeps verified commands under cutoff", () => {
  const m = sharedTravel(
    s,
    r.ends,
    { ...r, tolerance: 100 },
    e,
    [-0.01, 0.01],
    0,
  );
  expect(m.grids.at(-1)!.complete).toBe(false);
  expect(m.grids.at(-1)!.tested).toBe(50000);
  expect(m.grids.at(-1)!.nearest!.adjust).toBe(0);
  expect(() => sharedTravel(s, r.ends, r, e, [-0.01, 0.01], 0.025)).toThrow();
});
