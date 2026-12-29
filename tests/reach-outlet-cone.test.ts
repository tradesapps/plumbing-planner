import { expect, it } from "vitest";
import { fresh } from "../src/reach/session";
import { nearestOutlet } from "../src/reach/outlet-cone";
import { replay, witnesses } from "./reach/reference";
const stock = { minCut: 1, maxCut: 11 };
function make() {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, tail: 2, roll: 0 };
  s.locks.pipe = "pin";
  return s;
}
function tip(p: Parameters<typeof replay>[0], tail: number) {
  const x = replay(p);
  return x.slice(0, 3).map((v, i) => v + tail * x[i + 3]);
}
it("recovers off-grid last turns and cuts from independent socket walks", () => {
  for (const p of witnesses) {
    const s = make();
    s.pose = { ...s.pose, ...p, turn: p.turn + 0.0000005 };
    const before = structuredClone(s);
    const fit = nearestOutlet(s, tip(p, 4.23456), stock).fit!;
    expect(fit.miss).toBeLessThan(1e-11);
    expect(fit.pose.turn).toBeCloseTo(p.turn, 9);
    expect(fit.cut).toBeCloseTo(4.98456, 9);
    expect(fit.pose.roll).toBe(p.roll);
    expect(s).toEqual(before);
  }
});
it("uses the closest allowed cut, including a single physical cut", () => {
  const s = make();
  for (const [tail, cut] of [
    [0.1, 1],
    [18, 11],
  ]) {
    const fit = nearestOutlet(s, tip(s.pose, tail), stock).fit!;
    expect(fit.cut).toBe(cut);
    expect(fit.miss).toBeCloseTo(Math.abs(cut - 0.75 - tail), 10);
  }
  const x = nearestOutlet(s, tip(s.pose, 3), { minCut: 2, maxCut: 2 }).fit!;
  expect(x.delta[0]).toBeCloseTo(-1.75, 10);
});
it("can change length after a glued elbow, never after the tail is glued", () => {
  const s = make();
  s.locks.last = "installed";
  const target = tip({ ...s.pose, turn: 35 }, 4);
  const x = nearestOutlet(s, target, stock).fit!;
  expect(x.pose.turn).toBe(0);
  expect(x.pose.tail).toBeCloseTo(
    (6.25 * (1 + Math.cos((35 * Math.PI) / 180))) / 2 - 2.25,
    10,
  );
  s.locks.tail = "installed";
  expect(nearestOutlet(s, target, stock).fit!.pose).toEqual(s.pose);
  expect(
    nearestOutlet(s, target, { ...stock, maxCut: 2 }).domain.failure,
  ).toContain("held cut");
});
it("finds both tied grade boundaries and rejects an impossible held grade", () => {
  const s = make(),
    point = tip(s.pose, 5),
    r = { ...stock, minimumFall: 0.25 };
  const x = nearestOutlet(s, point, r).fit!;
  expect(x.tied).toBe("multiple");
  expect(Math.abs(x.pose.turn)).toBeCloseTo(
    (Math.acos(1 - 0.5 / Math.hypot(12, 0.25)) * 180) / Math.PI,
    9,
  );
  expect(x.axis[2]).toBeCloseTo(-0.25 / Math.hypot(12, 0.25), 10);
  s.locks.last = "pin";
  expect(nearestOutlet(s, point, r).domain.failure).toBe("outlet fall");
  s.pose.roll = 180;
  expect(nearestOutlet(s, point, r).domain.failure).toBe("connector fall");
});
it("keeps a permitted turn for a target on the connector axis", () => {
  const s = make();
  s.pose.turn = -40;
  const d = (7.5 + 6) * Math.SQRT1_2;
  const x = nearestOutlet(s, [8.34375 + 2.25 + d, 0, 1.75 - d], stock).fit!;
  expect(x.tied).toBe("all allowed");
  expect(x.pose.turn).toBe(-40);
  expect(x.miss).toBeCloseTo(6 * Math.SQRT1_2, 10);
});
it("requires valid dimensions, point and outlet", () => {
  for (const r of [
    { minCut: 0.75, maxCut: 1 },
    { minCut: 1, maxCut: 37 },
    { minCut: 5, maxCut: 2 },
    { ...stock, minimumFall: -1 },
  ])
    expect(() => nearestOutlet(make(), [0, 0, 0], r)).toThrow();
  expect(() => nearestOutlet(make(), [NaN, 0, 0], stock)).toThrow();
  expect(() => nearestOutlet(fresh(), [0, 0, 0], stock)).toThrow();
});
