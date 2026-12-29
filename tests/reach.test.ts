import { describe, expect, it } from "vitest";
import { build, initial } from "../src/reach/model";
import { solve, targetAt, targetFrom } from "../src/reach/solve";
import { fresh, apply, read, restore } from "../src/reach/session";

import { sample } from "../src/reach/map";
import { replay } from "./reach/reference";

describe("Reach", () => {
  it.each([
    [45, 5.3033, 9.8033],
    [22.5, 2.10476, 7.58134],
  ] as const)("hand offset %s", (angle, x, d) => {
    const m = build({ ...initial, roll: 0, angle });
    expect(m.cut).toBe(4.5);
    expect(m.point.x).toBeCloseTo(x, 4);
    expect(m.point.z).toBeCloseTo(-d, 4);
    expect(m.axis.z).toBeCloseTo(-1);
  });
  it("preserves a pin on solve, reload and failure", () => {
    const pin = apply(fresh(), { type: "lock", part: "first", state: "pin" });
    const b = read(
      JSON.stringify(
        apply(pin, { type: "solve", target: targetAt({ ...initial, gap: 6 }) }),
      ),
    );
    expect(b.pose.gap).toBeCloseTo(6);
    expect(b.pose.roll).toBe(initial.roll);
    expect(() =>
      apply(b, { type: "solve", target: targetAt({ ...initial, roll: 100 }) }),
    ).toThrow(/Fixed/);
    expect(b.locks.first).toBe("pin");
  });
  it("guards an installed joint", () => {
    const s = apply(fresh(), {
      type: "lock",
      part: "pipe",
      state: "installed",
    });
    expect(() =>
      apply(s, { type: "lock", part: "pipe", state: "free" }),
    ).toThrow();
    expect(() => apply(s, { type: "place", change: { roll: 17 } })).toThrow();
    expect(() => apply(s, { type: "place", change: { gap: 2 } })).toThrow();
    expect(apply(s, { type: "correct", part: "pipe" }).locks.pipe).toBe("pin");
  });
  it("distinguishes cutoff from an unverified match", () => {
    expect(solve(initial, fresh().locks, targetAt(initial), 0).status).toBe(
      "budget_exhausted",
    );
  });
});

it("rejects import that moves installed geometry or releases its lock", () => {
  const s = apply(fresh(), { type: "lock", part: "first", state: "installed" });
  expect(() => restore(s, JSON.stringify(fresh()))).toThrow(/installed/);
  expect(() =>
    restore(s, JSON.stringify({ ...s, pose: { ...initial, roll: 22 } })),
  ).toThrow(/locked/);
  expect(restore(s, JSON.stringify(s))).toEqual(s);
});
it("keeps a verified branch if the second trap branch is cut off", () => {
  const p = { ...initial, trap: 15, roll: -51, turn: 39 };
  const result = solve(p, fresh().locks, targetAt(p), 1);
  expect(result).toMatchObject({ status: "fit", complete: false });
});
it("reports signed shortage without altering accepted state", () => {
  const s = fresh();
  const t = targetAt({ ...initial, gap: -0.25 });
  expect(solve(s.pose, s.locks, t)).toMatchObject({
    status: "unresolved",
    reason: expect.stringContaining("-0.250"),
  });
  expect(() => apply(s, { type: "solve", target: t })).toThrow(/short/);
  expect(s).toEqual(fresh());
});
it("distinguishes two outlet directions at exactly the same point", () => {
  const s = fresh();
  const first = targetFrom(replay({ ...initial, roll: 0, turn: 90 }));
  const second = targetFrom(
    replay({
      ...initial,
      roll: (2 * Math.atan2(first.point.y, first.point.x) * 180) / Math.PI,
      turn: -90,
    }),
  );
  expect(first.point.distanceTo(second.point)).toBeLessThan(1e-8);
  expect(first.axis.angleTo(second.axis)).toBeGreaterThan(0.5);
  const a = apply(s, { type: "solve", target: first });
  const b = apply(s, { type: "solve", target: second });
  expect(a.pose.turn).toBeCloseTo(90);
  expect(b.pose.turn).toBeCloseTo(-90);
});
it("first pin changes a circle into a line, connector pin leaves the final roll", () => {
  let s = fresh();
  const circle = sample(s, "auto").rows[0];
  expect(circle.length).toBe(73);
  for (const m of circle)
    expect(Math.hypot(m.point.x, m.point.y)).toBeCloseTo(7.5 / Math.SQRT2, 8);
  s = apply(s, { type: "lock", part: "first", state: "pin" });
  const line = sample(s, "auto").rows[0];
  expect(line.length).toBe(25);
  line.forEach((pt, j) =>
    expect(pt.point.distanceTo(line[0].point)).toBeCloseTo(j / 2, 8),
  );
  s = apply(s, { type: "lock", part: "pipe", state: "pin" });
  const ends = sample(s, "auto").rows[0];
  expect(ends[0].axis.angleTo(ends[36].axis)).toBeCloseTo(Math.PI / 2, 8);
  expect(ends[0].face2.distanceTo(ends[36].face2)).toBe(0);
  expect(
    sample(apply(s, { type: "lock", part: "last", state: "pin" }), "auto").rows,
  ).toEqual([]);
});
it("recovers selectable trap and pair slices without seeing their poses", () => {
  let count = 0;
  for (const trap of [null, 70])
    for (const angle of [22.5, 45] as const) {
      const s = apply(fresh(), {
        type: "place",
        change: { trap, angle, turn: 54 },
      });
      for (const kind of ["trap", "surface", "turn", "gap"] as const) {
        for (const row of sample(s, kind).rows)
          for (const { point, axis } of row) {
            const result = solve(s.pose, s.locks, { point, axis });
            expect(result.status).toBe("fit");
            count++;
          }
      }
    }
  expect(count).toBeGreaterThan(1900);
});

it("does not grant a negative gap within the numerical replay tolerance", () => {
  const result = solve(
    initial,
    fresh().locks,
    targetAt({ ...initial, gap: -0.004 }),
  );
  expect(result).toMatchObject({
    status: "unresolved",
    reason: expect.stringContaining("-0.004"),
  });
});
it("uses the horizontal shoulder datum and both trap vertical datums", () => {
  const assembly = build({ ...initial, trap: 90 });
  expect(assembly.start.x).toBeCloseTo(0);
  expect(assembly.start.y).toBeCloseTo(8.34375);
  expect(assembly.start.z).toBeCloseTo(1.75);
});
