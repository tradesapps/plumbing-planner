import { it, expect } from "vitest";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { fallTicks } from "../src/reach/fall-ticks";
import { replay } from "./reach/reference";
const make = (trap: number | null = 0, turn = -17) => {
  const b = fresh();
  b.pose = { ...b.pose, trap, lead: 1, roll: 0, turn };
  return remember(b, targetAt(b.pose));
};
const limits = { position: 0.4, direction: 5 };
it("recovers the signed marks on the 7.5 inch connector", () => {
  const s = make();
  for (const division of [16, 32]) {
    const r = fallTicks(s, 0.25, 0.5, 0.5, limits, 7.5, division);
    expect(r.tested).toBe(7.5 * division);
    expect(r.choices.map((c) => c.turn)).toEqual(
      division === 16 ? [-18, -21] : [-18, -19.5, -21, -22.5],
    );
    expect(r.rejected + r.choices.length).toBe(r.tested);
    for (const c of r.choices) {
      expect((-c.inches! * 360) / 7.5).toBe(c.turn);
      const ref = replay({ ...s.pose, turn: c.turn + 0.5, roll: -0.5 });
      expect((-12 * ref[5]) / Math.hypot(ref[3], ref[4])).toBeCloseTo(
        c.exit!,
        9,
      );
    }
  }
});
it("switches sense at a vertical inlet and leaves held rolls exact", () => {
  const s = make(null, -21);
  s.locks.first = "pin";
  const r = fallTicks(s, 0.25, 100, 0.1, limits, 7.5);
  expect(r.choices.find((c) => c.turn === -21)?.inches).toBe(-7 / 16);
  s.locks.last = "installed";
  const x = fallTicks(s, 0.25, 100, 100, limits, 7.5);
  expect(x.tested).toBe(1);
  expect(x.choices[0]).toMatchObject({ turn: -21, inches: null });
});
it("checks a no tick case, hidden pipe and invalid circumference", () => {
  const s = make();
  expect(
    fallTicks(s, 0.25, 0, 0, { position: 0, direction: 0 }, 7.5).choices,
  ).toEqual([]);
  s.pose.gap = 0;
  expect(fallTicks(s, 0.25, 0, 0, limits).note).toContain("Hidden");
  expect(() => fallTicks(s, 0.25, 0, 0, limits, 0)).toThrow();
});
