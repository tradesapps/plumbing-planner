import { expect, it } from "vitest";
import { fresh, apply } from "../src/reach/session";
import { markedPairs } from "../src/reach/marks";
import { choosePair } from "../src/reach/pair-map";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
function example(angle: 45 | 22.5 = 45, roll = -19.49, turn = 30.51) {
  const s = fresh();
  const tail = 3.923924923367718;
  s.pose = { angle, trap: 65, lead: 1, gap: 3.5, tail, roll: 0, turn: 0 };
  s.locks.trap = "pin";
  function end(x: number, y: number) {
    const e = replay({ ...s.pose, roll: x, turn: y });
    return e.map((v, j) => (j < 3 ? v + tail * e[j + 3] : v));
  }
  const g = end(roll, turn);
  const t = targetFrom(g);
  function errors(x: number, y: number) {
    const d = end(x, y).map((v, i) => v - g[i]);
    return [
      Math.hypot(...d.slice(0, 3)),
      (360 / Math.PI) * Math.asin(Math.min(1, Math.hypot(...d.slice(3)) / 2)),
    ];
  }
  return { s, t, errors };
}
for (const a of [45, 22.5] as const)
  it("counts and ranks against a separate full-turn replay " + a, () => {
    const { s, t, errors } = example(a);
    const pos = a === 45 ? 1 / 16 : 1.25,
      dir = a === 45 ? 1 : 8,
      step = a === 45 ? 1 : 5;
    const r = markedPairs(s, t, pos, dir, step);
    const scores: number[] = [];
    for (let x = -180; x < 180; x += step)
      for (let y = -180; y < 180; y += step) {
        const [d, u] = errors(x, y);
        if (d <= pos && u <= dir) scores.push(Math.max(d / pos, u / dir));
      }
    scores.sort((a, b) => a - b);
    expect(r.count).toBe(scores.length);
    expect(r.choices.length).toBe(Math.min(scores.length, 6));
    for (const [j, c] of r.choices.entries()) {
      expect(c.fraction).toBeCloseTo(scores[j], 8);
      const p = choosePair(s, t, c.roll, pos, dir, c.rank, c.turn);
      expect(p.pose.gap).toBe(s.pose.gap);
    }
    if (a === 45) {
      expect(errors(-19, 31)[0]).toBeGreaterThan(pos);
      expect(r.choices[0]).toMatchObject({ roll: -19, turn: 30 });
    }
  });
it("counts the seam once and keeps fractional installed marks fixed", () => {
  const { s, t } = example(22.5, 180, 180);
  expect(markedPairs(s, t, 0, 0, 15).count).toBe(1);
  expect(markedPairs(s, t, 50, 180, 15).count).toBe(24 * 24);
  const e = example(45, -19.49, 30);
  expect(markedPairs(e.s, e.t, 0, 0).count).toBe(0);
  e.s.pose.roll = -19.49;
  e.s.locks.pipe = "installed";
  const r = markedPairs(e.s, e.t, 0, 0);
  expect(r.count).toBe(1);
  expect(r.firstRows).toBe(1);
  const c = r.choices[0],
    p = choosePair(e.s, e.t, c.roll, 0, 0, c.rank, c.turn);
  const changed = apply(e.s, { type: "place", change: p.pose });
  expect(changed.locks).toEqual(e.s.locks);
  expect(changed.pose.roll).toBe(-19.49);
  changed.locks.last = "pin";
  expect(markedPairs(changed, e.t).count).toBe(0);
  expect(() => markedPairs(s, t, 0, 0, 2)).toThrow();
});
