import { expect, it } from "vitest";
import { fallPairs } from "../src/reach/fall-pairs";
import { fresh, remember, adopt, type Session } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { fallTicks } from "../src/reach/fall-ticks";
import { replay } from "./reach/reference";
const limits = { position: 0.4, direction: 5 };
function example() {
  const b = fresh();
  b.pose = { ...b.pose, trap: 0, roll: 0, lead: 1, turn: -17 };
  return remember(b, targetAt(b.pose));
}
const pairs = (s: Session, budget?: number) =>
  fallPairs(s, 0.25, 0.5, 0.5, limits, 7.5, 7.5, 16, budget);
it("combines the five marks at two first settings", () => {
  const s = example(),
    r = pairs(s);
  expect(r).toMatchObject({
    verified: 5,
    rejected: 14395,
    unresolved: 0,
    pending: 0,
  });
  const exact = [];
  for (let i = -59; i <= 60; i++)
    for (let j = -59; j <= 60; j++) {
      const roll = i * 3,
        turn = -j * 3,
        goal = targetAt(s.pose);
      const ok = [-0.5, 0, 0.5].every((dx) =>
        [-0.5, 0, 0.5].every((dy) => {
          const ref = replay({ ...s.pose, roll: roll + dx, turn: turn + dy });
          return (
            ref[5] <= -0.25 / Math.hypot(12, 0.25) &&
            Math.hypot(
              ...ref.slice(0, 3).map((v, i) => v - goal.point.toArray()[i]),
            ) <= 0.4 &&
            goal.axis.dot(goal.axis.clone().fromArray(ref, 3)) >=
              Math.cos((5 * Math.PI) / 180)
          );
        }),
      );
      if (ok) exact.push([roll, turn].join());
    }
  expect(r.choices.map((c) => [c.roll, c.turn].join()).sort()).toEqual(
    exact.sort(),
  );
  const c = r.choices[2];
  expect(c).toMatchObject({ roll: 3, turn: -21, lead: 1 / 16, inches: 7 / 16 });
  const pinned = adopt(s, { ...s.pose, roll: c.roll, turn: c.turn }, "first");
  const check = pairs(pinned);
  expect(check.tested).toBe(120);
  expect(check.choices.every((d) => d.roll === 3 && d.lead === null)).toBe(
    true,
  );
  expect(check.verified).toBe(
    fallTicks(pinned, 0.25, 0.5, 0.5, limits, 7.5).choices.length,
  );
});
it("respects row budget and a missing lead", () => {
  const s = example();
  expect(pairs(s, 130)).toMatchObject({ tested: 120, pending: 14280 });
  expect(pairs(s, 0).rejected).toBe(0);
  expect(() => pairs(s, -1)).toThrow();
  const v = fresh();
  v.pose.turn = -21;
  expect(pairs(remember(v, targetAt(v.pose)))).toMatchObject({
    firstHeld: "no lead",
    tested: 120,
  });
});
