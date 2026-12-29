import { it, expect } from "vitest";
import sample from "../examples/paired-target-marks.json";
import { read } from "../src/reach/session";
import { sharedPieces } from "../src/reach/shared-pieces";
import { sharedWalk } from "../src/reach/shared-walk";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";

const r = sample.commands[0],
  e = r.errors,
  s = read(JSON.stringify(sample.start));
it("recovers common marks outside the originally selected connector row", () => {
  const x = sharedPieces(s, r.ends, r, e);
  expect(x.plan!.connector).toBe(4.5);
  expect(sharedPieces(s, r.ends, r, e, 4.5).tape!.choice).toBeNull();
  expect(x.tape!.totals.map((t) => t.count)).toEqual([0, 0, 2, 4]);
  const q = x.tape!.choice!;
  expect(q.connector).toBe("4 35/64″");
  expect(q.outlet).toBe("5 3/4″");
  expect(sharedWalk(false, 1, "tight").same!.tape!.choice).toBeNull();
  expect(
    sharedWalk(false, 1, "reuse").same!.tape!.totals.map((t) => t.count),
  ).toEqual([1, 1, 7, 28]);
  const held = placeOutlet(s, q.witness.replay.commands[0]);
  const z = sharedPieces(held, r.ends, r, e);
  expect(z.tape!.choice!.denominator).toBe(16);
  expect(z.tape!.choice!.witness.connector).toBe(4 + 35 / 64);
  const after = z.tape!.choice!.witness.replay.commands.reduce(
    placeOutlet,
    held,
  );
  expect(after.pose.gap).toBe(held.pose.gap);
  expect(after.pose.tail).toBe(held.pose.tail);
});
it.each([45, 22.5] as const)(
  "matches independent exhaustive fractions at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    const end = (c: number, l: number, t: number) => {
      const v = replay({ ...job.pose, gap: c - 1.5, turn: t });
      return {
        point: v.slice(0, 3).map((x, k) => x + (l - 0.75) * v[k + 3]),
        axis: v.slice(3),
      };
    };
    const ends = [end(4.522, 5.779, 43), end(4.533, 5.763, 68)];
    const bounds = {
      ...r,
      tolerance: 0.047,
      minConnector: 4.42,
      maxConnector: 4.63,
      minCut: 5.66,
      maxCut: 5.887,
    };
    const a = sharedPieces(job, ends, bounds, e),
      b = sharedPieces(job, [...ends].reverse(), bounds, e);
    expect(a.tape!.totals).toEqual(b.tape!.totals);
    const best = a.tape!.choice!;
    expect(best.witness.connector).toBe(b.tape!.choice!.witness.connector);
    expect(best.witness.outlet).toBe(b.tape!.choice!.witness.outlet);
    for (const { denominator: n, count } of a.tape!.totals) {
      const hits = [];
      for (let i = Math.ceil(4.43 * n); i <= 4.62 * n; i++)
        for (let j = Math.ceil(5.67 * n); j <= 5.877 * n; j++) {
          const c = i / n,
            l = j / n;
          let miss = 0;
          for (const dc of [-0.01, 0.01])
            for (const dl of [-0.01, 0.01])
              for (const dt of [-0.25, 0.25])
                for (const [k, t] of [43, 68].entries()) {
                  const p = end(c + dc, l + dl, t + dt);
                  miss = Math.max(
                    miss,
                    Math.hypot(...p.point.map((x, m) => x - ends[k].point[m])),
                  );
                }
          if (miss <= bounds.tolerance)
            hits.push({
              c,
              l,
              miss,
              simple: Number.isInteger(c * 16) || Number.isInteger(l * 16),
            });
        }
      expect(count).toBe(hits.length);
      if (n === best.denominator) {
        hits.sort(
          (u, v) => Number(v.simple) - Number(u.simple) || u.miss - v.miss,
        );
        expect(best.witness.connector).toEqual(hits[0].c);
        expect(best.witness.outlet).toEqual(hits[0].l);
      }
    }
  },
);
it("checks every B stop against the requested translation and replays both commands", () => {
  const baseline = sharedWalk(false, 0, "reuse");
  const v = [Math.cos(Math.PI / 8), 0, -Math.sin(Math.PI / 8)];
  const kinds = { replace: 0, tape: 0, continuous: 0 };
  for (let n = -45; n <= 60; n++) {
    const x = sharedWalk(false, 2, "move", n);
    x.ends[1].point.forEach((a, i) =>
      expect(a).toBeCloseTo(baseline.ends[1].point[i] + (v[i] * n) / 1000, 10),
    );
    expect(x.ends[1].axis).toEqual(baseline.ends[1].axis);
    expect(x.pinned.pose.gap).toBe(x.final!.pose.gap);
    expect(x.final!.locks).toEqual(x.pinned.locks);
    expect(x.steps.commands.reduce(placeOutlet, x.steps.start)).toEqual(
      x.accepted,
    );
    expect(x.pinned.pose.tail === x.final!.pose.tail).toBe(!!x.selected);
    if (n === -16) expect(x.connector).toBe(4 + 35 / 64);
    if (n === 30) expect(x.same!.tape!.choice).toBeNull();
    if (n === 50) expect(x.selected).toBeNull();
    kinds[
      x.same?.tape?.choice ? "tape" : x.selected ? "continuous" : "replace"
    ]++;
  }
  console.log(kinds);
  expect(() => sharedWalk(false, 1, "move", 61)).toThrow();
}, 15000);
