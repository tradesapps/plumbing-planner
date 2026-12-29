import { expect, it } from "vitest";
import { gridAllowance } from "../src/reach/grid-allowance";
import { fresh, remember, adopt } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const request = {
  first: 0.5,
  second: 0.5,
  lead: 7.5,
  connector: 7.5,
  limits: { position: 1.2, direction: 20 },
};
function fixture(turn = -15) {
  const b = fresh();
  b.pose = { ...b.pose, trap: 0, lead: 1, roll: 0, turn };
  return remember(b, targetAt(b.pose));
}
it("finds a setting outside the closest six and verifies every rival independently", () => {
  const s = fixture(),
    result = gridAllowance(s, request);
  expect(result).toMatchObject({
    total: 14400,
    verified: 75,
    compared: 75,
    complete: true,
    leaderNominalRank: 13,
  });
  const [best, ...others] = result.rows;
  expect(best).toMatchObject({
    rank: 1,
    nominalRank: 13,
    choice: { roll: 6, turn: -33 },
  });
  const goal = replay(s.pose);
  const pass = (roll: number, turn: number) => {
    const m = replay({ ...s.pose, roll, turn });
    const z =
      (m[5] + replay({ ...s.pose, roll, turn: turn + 180 })[5]) /
      (2 * Math.SQRT1_2);
    return (
      Math.max(z, m[5]) <= -0.25 / Math.hypot(12, 0.25) &&
      Math.hypot(...m.slice(0, 3).map((v, i) => v - goal[i])) <= 1.2 &&
      m.slice(3).reduce((sum, x, i) => sum + x * goal[i + 3], 0) >=
        Math.cos(Math.PI / 9)
    );
  };
  let count = 0;
  for (let i = -59; i <= 60; i++)
    for (let j = -59; j <= 60; j++) {
      if (
        [-0.5, 0, 0.5].every((x) =>
          [-0.5, 0, 0.5].every((y) => pass(i * 3 + x, -j * 3 + y)),
        )
      )
        count++;
    }
  expect(count).toBe(result.verified);
  for (const row of others) {
    const { roll, turn } = row.failure!.witness;
    expect(pass(roll, turn)).toBe(false);
    expect(
      Math.max(
        Math.abs(roll - row.choice.roll),
        Math.abs(turn - row.choice.turn),
      ),
    ).toBeLessThan(best.lower!.width);
  }
  for (let i = -10; i <= 10; i++)
    for (let j = -10; j <= 10; j++)
      expect(
        pass(
          6 + (i * best.lower!.width) / 10,
          -33 + (j * best.lower!.width) / 10,
        ),
      ).toBe(true);
});
it("keeps uncertainty, caps and work outside the comparison budget separate", () => {
  const s = fixture();
  const r = gridAllowance(s, { ...request, refinePairs: 6 });
  expect(r.leaderNominalRank).toBeUndefined();
  expect(r.unranked).toBe(69);
  expect(r.bestKnown).toBeDefined();
  expect(
    gridAllowance(s, { ...request, refinePairs: 0 }).bestKnown,
  ).toBeDefined();
  const cut = gridAllowance(s, { ...request, budget: 120 });
  expect(cut.pending).toBe(14280);
  expect(cut.leaderNominalRank).toBeUndefined();
  const cap = gridAllowance(s, { ...request, cap: 0.5 });
  expect(cap.capped).toBe(75);
  expect(cap.leaderNominalRank).toBeUndefined();
  expect(() => gridAllowance(s, { ...request, refinePairs: 513 })).toThrow();
});
it("returns the five-setting comparison and fixes the lead on pin", () => {
  const s = fixture(-17),
    opts = { ...request, limits: { position: 0.4, direction: 5 } };
  const r = gridAllowance(s, opts);
  expect(r.leaderNominalRank).toBe(3);
  const c = r.bestKnown!;
  const pinned = adopt(s, { ...s.pose, roll: c.roll, turn: c.turn }, "first");
  const held = gridAllowance(pinned, opts);
  expect(held.tested).toBe(120);
  expect(
    held.rows.every((x) => x.choice.roll === 3 && x.choice.lead === null),
  ).toBe(true);
});
