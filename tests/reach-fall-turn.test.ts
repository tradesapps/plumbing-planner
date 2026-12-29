import { it, expect } from "vitest";
import { fallTurns, tryFall } from "../src/reach/fall-turn";
import { fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
for (const [i, p] of witnesses.entries())
  it("agrees with independent directions and boundaries " + i, () => {
    const s = fresh();
    s.pose = { ...s.pose, ...p, angle: p.angle as 22.5 | 45 };
    const vertical = (turn: number) => replay({ ...p, turn })[5];
    const start = vertical(0);
    // Averaging opposite rolls cancels the rotation, leaving cos(angle) times v.
    const connector =
      (start + vertical(180)) / (2 * Math.cos((p.angle * Math.PI) / 180));
    for (const g of [0, 0.25, 4, 12]) {
      const r = fallTurns(s, g);
      const passes = (z: number) =>
        -12 * z >= g * Math.sqrt(Math.max(0, 1 - z * z)) - 1e-10;
      for (let k = -720; k <= 720; k++) {
        const turn = k / 4;
        const inSpan = r.intervals.some(
          ([a, b]) => turn >= a - 1e-8 && turn <= b + 1e-8,
        );
        if (inSpan !== (passes(connector) && passes(vertical(turn))))
          throw Error([i, g, turn, r.intervals].join(" "));
      }
      for (const span of r.intervals)
        for (const t of span) {
          expect(passes(vertical(t))).toBe(true);
          expect(tryFall(s, g, t).pose.turn).toBe(t);
        }
    }
  });
it("includes the connector threshold for a fixed trap at a 22.5° pair", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, roll: 0, angle: 22.5 };
  const r = fallTurns(s, 12 * Math.tan(Math.PI / 8));
  expect(r.connectorOK).toBe(true);
  // The connector sits exactly at its threshold. The second turn can drop further.
  expect(r.intervals).toHaveLength(2);
  expect(r.totalDegrees).toBeGreaterThan(0);
  expect(fallTurns(s, 5).intervals).toEqual([]);
});
it("holds installed pipes and refuses changes even within a good interval", () => {
  const s = fresh();
  s.locks.tail = "installed";
  s.pose.tail = 3;
  expect(fallTurns(s).intervals).toEqual([[0, 0]]);
  expect(() => tryFall(s, 0, 1)).toThrow(/held/);
  s.pose.turn = 180;
  expect(fallTurns(s).intervals).toEqual([]);
  expect(() => tryFall(s, 0.25, 180)).toThrow(/misses/);
  expect(() => fallTurns(s, NaN)).toThrow(/nonnegative/);
});
it("includes the level and limiting tangencies with a vertical inlet", () => {
  const s = fresh();
  s.pose.angle = 22.5;
  expect(fallTurns(s, 0).intervals).toEqual([[-180, 180]]);
  expect(fallTurns(s, 12).intervals).toEqual([[-180, 180]]);
  s.pose.angle = 45;
  expect(fallTurns(s, 0).intervals).toEqual([[-180, 180]]);
  expect(() => tryFall(s, -1, 0)).toThrow();
  expect(tryFall(s, 0, 0).exit).toBeNull();
});
