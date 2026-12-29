import { expect, it } from "vitest";
import { fresh } from "../src/reach/session";
import { comparePlacement, placementDiff } from "../src/reach/placement-diff";
import { targetFrom } from "../src/reach/solve";
import pair from "../examples/three-families.json";
function job() {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, lead: 1, roll: 0, turn: 0, tail: 2 };
  return s;
}
it("distinguishes equal length material that translated from unchanged pipe", () => {
  const s = job(),
    d = placementDiff(s, { ...s.pose, lead: 4 });
  expect(d.map((x) => x.action)).toEqual([
    "unchanged",
    "longer",
    "moved",
    "moved",
    "moved",
    "moved",
  ]);
  expect(d[1].difference).toBe(3);
  expect(d[1].start).toBe(0);
  for (const p of d.slice(2)) {
    expect(p.start).toBeCloseTo(3, 12);
    expect(p.end).toBeCloseTo(3, 12);
    expect(p.degrees).toBeCloseTo(0, 12);
  }
});
it("checks displacement at the socket stop and rotation at both faces", () => {
  const s = job(),
    d = placementDiff(s, { ...s.pose, roll: 90 });
  // 90° roll sweeps a chord sqrt(2) times the radial
  // distance. For a 45° elbow this equals travel along the axis.
  expect(d[2].start).toBe(0);
  expect(d[2].end).toBeCloseTo(2.25, 11);
  expect(d[3].start).toBeCloseTo(1.5, 11);
  expect(d[3].end).toBeCloseTo(6, 11);
  expect(d[3].degrees).toBeCloseTo(60, 10);
  expect(d[3].difference).toBe(0);
});
it("keeps all upstream faces on a held outlet resize", () => {
  const s = job();
  s.locks.last = "installed";
  s.locks.first = "pin";
  const d = placementDiff(s, { ...s.pose, tail: 1 });
  expect(d[0].holds.map((x) => x.state)).toEqual(["pin", "installed"]);
  expect(
    d
      .slice(0, 5)
      .every((x) => x.action === "held" && x.start === 0 && x.end === 0),
  ).toBe(true);
  expect(d[5]).toMatchObject({
    action: "shorter",
    start: 0,
    difference: -1,
    oldCut: 2.75,
    newCut: 1.75,
  });
  expect(d[5].end).toBeCloseTo(1, 10);
  expect(() => placementDiff(s, { ...s.pose, gap: 2 })).toThrow("held");
});
it("identifies the two product substitutions and rejects caps", () => {
  const s = job();
  s.pose.trap = 30;
  s.locks.trap = "installed";
  const t = targetFrom(pair.commands[1].target!);
  const report = comparePlacement(s, t, 22.5, 30);
  expect(
    report.parts
      .filter((x) => x.action === "different bend")
      .map((x) => x.part),
  ).toEqual(["first", "last"]);
  expect(report.parts[0].action).toBe("held");
  expect(() =>
    comparePlacement(s, t, 22.5, 30, undefined, { connector: { max: 3 } }),
  ).toThrow();
  expect(s.pose.angle).toBe(45);
});
