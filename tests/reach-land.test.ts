import { it, expect } from "vitest";
import { land } from "../src/reach/land";
import { fresh, apply } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
for (const [j, w] of witnesses.entries())
  it("lands downstream of an installed elbow " + j, () => {
    const s = fresh();
    s.pose = {
      ...s.pose,
      angle: w.angle as 45 | 22.5,
      roll: w.roll,
      trap: w.trap,
      lead: w.trap === null ? null : 1,
    };
    s.locks.first = "installed";
    const end = replay(w);
    const tail = j === 0 ? 0.25 : j === 1 ? 36 : 4;
    const xyz = end.slice(0, 3).map((x, i) => x + tail * end[i + 3]);
    const r = land(s, xyz);
    if (!r.fit) throw Error(r.reason);
    const p = apply(s, { type: "place", change: r.fit.pose }).pose;
    expect(p.roll).toBe(w.roll);
    expect(p.trap).toBe(w.trap);
    expect(p.gap).toBeCloseTo(w.gap, 8);
    expect(p.tail).toBeCloseTo(tail, 8);
    expect(p.turn).toBeCloseTo(w.turn, 8);
    r.axis.forEach((x, i) => expect(x).toBeCloseTo(end[i + 3], 9));
  });
it("preserves a fully installed run, rejecting changes downstream", () => {
  const s = fresh();
  s.pose.tail = 4;
  s.locks.tail = "installed";
  const end = replay(s.pose);
  const xyz = end.slice(0, 3).map((x, i) => x + 4 * end[i + 3]);
  expect(land(s, xyz).fit?.pose).toEqual(s.pose);
  expect(land(s, [xyz[0], xyz[1], xyz[2] - 1]).reason).toBeTruthy();
  s.locks.tail = "free";
  s.locks.pipe = "pin";
  expect(land(s, [xyz[0] + 0.1, xyz[1], xyz[2]]).reason).toBeTruthy();
});
it("rejects invalid and out of bounds targets", () => {
  for (const p of [
    [NaN, 0, 0],
    [1, 2],
    [100, 200, 300],
    [0, 0, 0],
  ])
    expect(land(fresh(), p).reason).toBeTruthy();
});
