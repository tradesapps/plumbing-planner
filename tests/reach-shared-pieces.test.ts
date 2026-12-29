import { it, expect } from "vitest";
import sample from "../examples/shared-pieces.json";
import other from "../examples/shared-connector.json";
import { read } from "../src/reach/session";
import { sharedPieces } from "../src/reach/shared-pieces";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";

const r = sample.commands[0],
  e = r.errors,
  s = read(JSON.stringify(sample.start));
it("identifies the thin overlap, reversing targets and preserving installed lengths", () => {
  const x = sharedPieces(s, r.ends, r, e),
    y = sharedPieces(s, [...r.ends].reverse(), r, e);
  expect(x.plan!.connector).toBe(4.5546875);
  expect(x.plan!.interval[1] - x.plan!.interval[0]).toBeLessThan(0.0002);
  expect(x.plan!.outlet).toBeCloseTo(5.76273651, 7);
  for (const i of [0, 1]) {
    expect(x.span![i]).toBeCloseTo(y.span![i], 10);
    const edge = sharedPieces(s, r.ends, r, e, x.span![i]);
    expect(edge.plan!.choices[0].tail).toBe(edge.plan!.choices[1].tail);
  }
  expect(sharedPieces(s, r.ends, r, e, 4.5625).plan).toBeNull();
  const pin = placeOutlet(s, x.plan!.replay.commands[0]);
  for (const pipe of ["pin", "installed"] as const) {
    const job = { ...pin, locks: { ...pin.locks, pipe } };
    const z = sharedPieces(job, r.ends, r, e);
    expect(z.plan!.outlet).toBeCloseTo(x.plan!.outlet, 10);
    expect(z.plan!.replay.commands.reduce(placeOutlet, job).locks.pipe).toBe(
      pipe,
    );
  }
  const no = sharedPieces(s, other.commands[0].ends, r, e);
  expect(no.connectorOnly).not.toBeNull();
  expect(no.span).toBeNull();
  expect(no.failure).toContain("different outlet");
});
it.each([45, 22.5] as const)(
  "verifies the full projected range against independent distances at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    const target = (c: number, l: number, t: number) => {
      const a = replay({ ...job.pose, gap: c - 1.5, turn: t });
      return {
        point: a.slice(0, 3).map((v, i) => v + (l - 0.75) * a[i + 3]),
        axis: a.slice(3),
      };
    };
    const ends = [target(4.551, 5.79, 45), target(4.57, 5.76, 71)];
    const q = { ...r, tolerance: 0.055 };
    const x = sharedPieces(job, ends, q, e);
    expect(x.span).toBeTruthy();
    const [lo, hi] = x.span!;
    const miss = (c: number, l: number) => {
      let worst = 0;
      for (const dc of [-0.01, 0.01])
        for (const dl of [-0.01, 0.01])
          for (const dt of [-0.25, 0.25])
            for (const [i, t] of [45, 71].entries()) {
              const p = target(c + dc, l + dl, t + dt);
              worst = Math.max(
                worst,
                Math.hypot(...p.point.map((v, j) => v - ends[i].point[j])),
              );
            }
      return worst;
    };
    for (let i = 0; i <= 16; i++) {
      const c = i === 16 ? hi : lo + ((hi - lo) * i) / 16;
      const w = sharedPieces(job, ends, q, e, c).plan!;
      const [a, b] = w.interval;
      for (const l of [a, b, w.outlet])
        expect(miss(c, l)).toBeLessThanOrEqual(q.tolerance + 1e-9);
      expect(miss(c, a - 1e-6)).toBeGreaterThan(q.tolerance);
      expect(miss(c, b + 1e-6)).toBeGreaterThan(q.tolerance);
    }
    const single = sharedPieces(
      job,
      ends,
      { ...q, minConnector: 4.55, maxConnector: 4.57 },
      e,
    );
    expect(single.span![0]).toBeCloseTo(4.56, 9);
    expect(single.span![1]).toBeCloseTo(4.56, 9);
  },
);
import { sharedWalk } from "../src/reach/shared-walk";
it("previews the same cuts in the roll and tight examples", () => {
  for (const mode of ["reuse", "tight"] as const) {
    const a = sharedWalk(false, 1, mode),
      b = sharedWalk(false, 2, mode);
    expect({ ...a.accepted.pose, turn: b.accepted.pose.turn }).toEqual(
      b.accepted.pose,
    );
    expect(a.accepted.locks).toEqual(b.accepted.locks);
    expect(b.steps.commands.reduce(placeOutlet, b.steps.start)).toEqual(
      b.accepted,
    );
    expect(b.same!.plan!.outlet).toBeCloseTo(
      mode === "tight" ? 5.76273650556 : 5.75,
      9,
    );
  }
  expect(() => sharedWalk(true, 1, "reuse")).toThrow();
});
