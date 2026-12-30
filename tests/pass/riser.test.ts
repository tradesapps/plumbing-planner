import { expect, it } from "vitest";
import { initial } from "../../src/pass/plumb";
import { exampleWall } from "../../src/pass/vent";
import {
  reverse,
  reverseInput,
  reverseExample,
  nearTurn,
  checkReverse,
} from "../../src/pass/reverse";
import {
  elbows,
  riser,
  riserPacket,
  riseAngle,
  singleRoll,
} from "../../src/pass/riser";
const r = reverseExample();
function start(roll: number) {
  return checkReverse(
    reverse(
      r,
      { ...initial, pitch: 0.25, side: -1 },
      reverseInput(r, exampleWall),
      { ...nearTurn, roll },
    ),
    "angled",
    6,
  );
}
it("requires the actual three-dimensional angle including the grade", () => {
  const t = start(39);
  expect(riseAngle(t.h.up)).toBeCloseTo(39.01534715, 7);
  const pair = elbows(t.h);
  expect(pair).toHaveLength(4);
  for (const p of pair) {
    const m = p.mid!;
    expect(m.length()).toBeCloseTo(1, 12);
    expect(m.dot(t.h.up)).toBeCloseTo(Math.cos(Math.PI / 8), 12);
    expect(m.y).toBeCloseTo(Math.cos(Math.PI / 8), 12);
  }
  expect(pair[0].mid!.distanceTo(pair[1].mid!)).toBeGreaterThan(0.3);
  expect(elbows(start(45).h)).toHaveLength(0);
  expect(elbows(start(singleRoll(45)).h).map((o) => o.name)).toEqual([
    "321",
    "326-324",
    "324-324",
  ]);
});
it("distinguishes a clear bare pipe from a clash at the next fitting", () => {
  const t = start(39);
  expect(t.fails).toEqual([]);
  for (const e of elbows(t.h)) {
    const q = riser(t, e);
    expect(q.stop.toArray()).toEqual(t.h.tip.toArray());
    expect(q.pass).toBe(false);
    expect(() => riserPacket(q)).toThrow();
  }
  const e = elbows(t.h)[1];
  const q = riser(t, e, false);
  expect(q.pass).toBe(true);
  expect(q.cut).toBe(13.75);
  expect(q.seat.x).toBe(q.end.x);
  expect(q.seat.z).toBe(q.end.z);
  expect(q.trial.h.bore).toEqual(t.h.bore);
  expect(q.min).toBeCloseTo(10.2478, 4);
  expect(q.max).toBeCloseTo(17.2955, 4);
  expect(riser(t, e, false, q.min - 0.001).pass).toBe(false);
  expect(riser(t, e, false, q.max + 0.001).pass).toBe(false);
  expect(() => riser(t, e, false, q.original + 0.01)).toThrow();
});
it("clears a stud with an early turn without dropping unrelated checks", () => {
  const a = start(40);
  expect(a.fails).toEqual(["stud"]);
  expect(elbows(a.h).some((e) => riser(a, e, false).pass)).toBe(true);
  const b = start(singleRoll(22.5));
  expect(b.fails).toContain("ventHub");
  expect(elbows(b.h).some((e) => riser(b, e, false).pass)).toBe(false);
  const c = start(singleRoll(45));
  const one = riser(c, elbows(c.h)[0], false);
  expect(one.e.name).toBe("321");
  expect(one.pass).toBe(true);
  expect(one.trial.lengths.slice(0, 8)).toEqual(c.lengths.slice(0, 8));
});
it("can leave the held pipe untouched at a different takeoff", () => {
  const t = start(37.5);
  const plans = elbows(t.h)
    .map((e) => riser(t, e))
    .filter((q) => q.pass);
  expect(plans).toHaveLength(1);
  const row = riserPacket(plans[0]);
  expect(row.tip.toArray()).toEqual(t.h.tip.toArray());
  expect(row.cuts[8]).toBe(t.lengths[8]);
  expect(row.extension.hand).toBe(1);
});
