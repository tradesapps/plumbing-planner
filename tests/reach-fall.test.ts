import { it, expect } from "vitest";
import { fresh } from "../src/reach/session";
import { segment, stationFit } from "../src/reach/segment";
import { replay } from "./reach/reference";
const a = [10, -3, -7.25],
  b = [10, 3, -7.25];
it("clips both sides of a horizontal contact at the independent grade threshold", () => {
  const s = fresh();
  s.pose.roll = 0;
  const l = segment(s, a, b, 0.25);
  expect(l.geometric).toEqual([[0, 6]]);
  expect(l.spans.length).toBe(2);
  // v=(1,0,-1)/sqrt(2), h=(10,y,-5), w=(2.5,y,2.5)
  // hence -u.z=1/2-2.5/sqrt(25+2 y²).
  const y = Math.sqrt(
    ((2.5 / (0.5 - 0.25 / Math.hypot(12, 0.25))) ** 2 - 25) / 2,
  );
  expect(l.spans[0][1]).toBeCloseTo(3 - y, 9);
  expect(l.spans[1][0]).toBeCloseTo(3 + y, 9);
  for (const station of [3 - y, 3 + y]) {
    const r = stationFit(s, l, station);
    const axis = replay(r.fit!.pose).slice(3);
    expect((-12 * axis[2]) / Math.hypot(axis[0], axis[1])).toBeCloseTo(0.25, 9);
  }
  expect(stationFit(s, l, 3).reason).toMatch(/Outlet/);
  expect(segment(s, a, b, 0).spans).toEqual([[0, 6]]);
});
it("preserves geometric evidence when the connector is too shallow", () => {
  const s = fresh();
  s.pose.roll = 0;
  const line = segment(s, a, b, 13);
  expect(line.geometric).toEqual([[0, 6]]);
  expect(line.spans).toEqual([]);
  expect(stationFit(s, line, 3).reason).toMatch(/Connector/);
  expect(() => segment(s, a, b, -0.01)).toThrow();
  expect(() => segment(s, a, b, NaN)).toThrow();
});
it("respects an installed last outlet", () => {
  const s = fresh();
  s.pose.roll = 0;
  s.pose = stationFit(s, segment(s, a, b), 3).fit!.pose;
  s.locks.tail = "installed";
  expect(segment(s, a, b, 0).spans[0][0]).toBeCloseTo(3, 8);
  expect(segment(s, a, b, 0.25).spans).toHaveLength(0);
});
