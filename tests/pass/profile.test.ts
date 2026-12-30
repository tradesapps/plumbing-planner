import { expect, it } from "vitest";
import { first, check } from "../../src/pass/check";
import { control, fromJob } from "../../src/pass/profile";

const job = {
  joistRun: "perpendicular",
  drainOrientation: "horizontal",
  drainDir: "+Y",
  joistKind: "2x10",
  fixtures: [{ kind: "shower", outlet: "floor", x: "4" }],
  drainX: '3"',
  wallLength: "8",
  joistSpacingIn: 16,
  joistOffset: '9"',
  slopeInPerFt: 0.25,
  constraints: { allowSixteenthBends: false, allowJoistPenetrations: false },
  holes: [1, 2, 3, 4].map((which) => ({
    which: String(which),
    member: "joist",
    x: "6",
    y: "3",
    z: '-4.5"',
    diameter: "2.5",
  })),
};
it("reads only authored openings, member numbering and the joist top datum", () => {
  const p = fromJob({ job, project: { existingHoles: [] } });
  expect(p.gates.map((h) => h.x)).toEqual([41, 25, 9]);
  expect(p.gates.map((h) => h.index)).toEqual([3, 2, 1]);
  expect(p.gates[0].depth).toBe(4.5);
  expect(
    fromJob({ job: { ...job, holeElevation: "top" } }).gates[0].depth,
  ).toBe(5.75);
  expect(p.limits).toEqual({ newBores: false, smallBends: false });
});
it("avoids guessing an omitted crossing or extra option", () => {
  for (const holes of [job.holes.slice(1), [...job.holes, job.holes[0]]])
    expect(() => fromJob({ job: { ...job, holes } })).toThrow(/one recorded/);
});
it("bounds any path using the same gates, independently of the fitting list", () => {
  const r = check(control(), first);
  expect(r.state).toBe("center-blocked");
  expect(r.center.center.shortfall).toBeCloseTo(13 / 24, 9);
  expect(r.faces.faces.shortfall).toBeCloseTo(
    33.5 / 48 - 2.5 + 2.375 * Math.hypot(1, 1 / 48),
    9,
  );
  expect(r.estimate).toBeCloseTo(0.28671600937, 9);
  expect(r.rows[1].margin).toBeGreaterThan(0);
  const pair = check({ ...control(), gates: control().gates.slice(1) }, first);
  expect(pair.center.center.shortfall).toBeCloseTo(5 / 24, 9);
});
it("keeps center uncertainty independent and separates a common datum change", () => {
  const p = control();
  expect(check(p, { ...first, uncertainty: 0.125 }).state).toBe(
    "center-blocked",
  );
  expect(check(p, { ...first, uncertainty: 0.28 }).state).toBe("face-blocked");
  expect(check(p, { ...first, uncertainty: 0.3125 }).state).toBe("uncertain");
  expect(
    check(
      { ...p, gates: p.gates.map((g) => ({ ...g, depth: g.depth + 0.5 })) },
      first,
    ).center,
  ).toEqual(check(p, first).center);
});
it("a single hole can be too tight even when all reported centers follow grade", () => {
  const p = control();
  const t = { ...first, model: "regraded" as const };
  expect(check(p, t).state).toBe("straight");
  const r = check(p, { ...t, extra: 0.125, uncertainty: 1 });
  expect(r.state).toBe("face-blocked");
  expect(r.faces.start).toEqual(r.faces.end);
  expect(r.estimate).toBeNull();
  expect(r.faces.faces.shortfall).toBeCloseTo(0.03179247586, 9);
  expect(p).toEqual(control());
});
it("honors a tight interior opening even when the end pair alone works", () => {
  const p = control();
  p.gates[2].depth += 1;
  p.gates[1].depth -= 0.2;
  const r = check(p, first);
  expect(r.center.end).toBe(2);
  expect(r.state).toBe("center-blocked");
});
it("does not extrapolate one constant-slope miss to all stepped routes", () => {
  const p = control();
  p.gates[1].depth += 1;
  p.gates[2].depth += 2;
  const r = check(p, first);
  expect(r.edge).toBeLessThan(0);
  expect(r.state).toBe("open");
});
it("can replay a straight witness with its actual face projection", () => {
  const t = { ...first, model: "regraded" as const };
  for (const grade of [0.25, 0.375, 0.5]) {
    const r = check(control(), { ...t, grade });
    for (const row of r.rows) {
      for (const x of [-0.75, 0.75]) {
        const low =
          r.origin +
          (row.s + x) * (grade / 12) +
          1.1875 * Math.hypot(1, grade / 12);
        expect(low).toBeLessThan(row.depth + 1.25);
      }
    }
  }
});
