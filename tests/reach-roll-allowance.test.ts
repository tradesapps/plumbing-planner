import { expect, it } from "vitest";
import { fresh, remember } from "../src/reach/session";
import { fallPairs } from "../src/reach/fall-pairs";
import { compareAllowance, rollAllowance } from "../src/reach/roll-allowance";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";

const limits = { position: 0.4, direction: 5 };
function fixture() {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, lead: 1, roll: 0, turn: -17 };
  return remember(s, targetAt(s.pose));
}
it("replays five independent lower boxes and every failing witness", () => {
  const s = fixture();
  const p = fallPairs(s, 0.25, 0.5, 0.5, limits, 7.5, 7.5);
  const r = compareAllowance(s, 0.25, limits, p, 0.5, 0.5);
  expect(r.leader).toBe(3);
  expect(r.rows).toHaveLength(5);
  const goal = replay(s.pose);
  function pass(roll: number, turn: number) {
    const ref = replay({ ...s.pose, roll, turn });
    const z =
      (ref[5] + replay({ ...s.pose, roll, turn: turn + 180 })[5]) /
      (2 * Math.SQRT1_2);
    return (
      Math.max(z, ref[5]) <= -0.25 / Math.hypot(12, 0.25) &&
      Math.hypot(...ref.slice(0, 3).map((x, i) => x - goal[i])) <=
        limits.position &&
      ref.slice(3).reduce((sum, v, i) => sum + v * goal[i + 3], 0) >=
        Math.cos((limits.direction * Math.PI) / 180)
    );
  }
  for (const { lower, failure, choice } of r.rows) {
    expect(lower!.width).toBeGreaterThanOrEqual(0.5);
    expect(failure!.width - lower!.width).toBeLessThan(0.00015);
    const { roll, turn } = failure!.witness;
    expect(
      Math.max(Math.abs(roll - choice.roll), Math.abs(turn - choice.turn)),
    ).toBeLessThanOrEqual(failure!.width + 1e-8);
    expect(pass(roll, turn)).toBe(false);
    for (let i = -10; i <= 10; i++)
      for (let j = -10; j <= 10; j++)
        expect(
          pass(
            choice.roll + (i * lower!.width) / 10,
            choice.turn + (j * lower!.width) / 10,
          ),
        ).toBe(true);
  }
  expect(r.rows[2].lower!.width).toBeCloseTo(1.84333, 5);
  expect(r.rows[0].failure!.reason).toBe("exit");
  expect(r.rows[2].failure!.reason).toBe("position");
});
it("never declares a leader under overlapping bounds or an early cap", () => {
  const s = fixture(),
    p = fallPairs(s, 0.25, 0.5, 0.5, limits, 7.5, 7.5);
  const cut = compareAllowance(s, 0.25, limits, p, 0.5, 0.5, 10, 0);
  expect(cut.leader).toBeUndefined();
  expect(
    cut.rows.every((c) => c.lower?.width === 0.5 && c.refinements === 0),
  ).toBe(true);
  const capped = compareAllowance(s, 0.25, limits, p, 0.5, 0.5, 0.3);
  expect(capped.leader).toBeUndefined();
  expect(capped.rows.every((c) => c.status === "cap" && !c.failure)).toBe(true);
});
it("preserves the signed seam on a pin and leaves an unfinished check open", () => {
  const s = fresh();
  s.pose.roll = 180;
  s.pose.turn = -28;
  const t = remember(s, targetAt(s.pose));
  t.locks.first = "pin";
  const r = rollAllowance(t, 0.25, limits, 45);
  expect(r.failure!.witness.roll).toBe(180);
  expect(r.lower!.width).toBeGreaterThan(0);
  const zero = rollAllowance(t, 0.25, { position: 0, direction: 0 });
  expect(zero.status).toBe("unresolved");
  expect(zero.failure).toBeUndefined();
  t.locks.last = "installed";
  expect(rollAllowance(t, 0.25, limits).status).toBe("held");
  expect(rollAllowance(fixture(), 0.25, limits, -0)).toMatchObject({
    status: "cap",
  });
  expect(() => rollAllowance(t, 0.25, limits, 181)).toThrow();
});
