import { expect, it } from "vitest";
import {
  reverse,
  reverseInput,
  reverseExample,
  nearTurn,
} from "../../src/pass/reverse";
import { initial } from "../../src/pass/plumb";
import { exampleWall } from "../../src/pass/vent";
import { heldRange, heldTurn, recoverHeld } from "../../src/pass/held-turn";
const r = reverseExample(),
  low = reverseInput(r, exampleWall);
const anchor = reverse(r, { ...initial, pitch: 0.25, side: -1 }, low, nearTurn);
it("compensates two cuts without rounding any pinned endpoints", () => {
  for (const side of [-1, 1] as const)
    for (const source of ["table", "print"] as const) {
      const base = reverse(
        r,
        { ...initial, pitch: 0.25, side, source },
        low,
        nearTurn,
      );
      for (const span of [8, 8.00034, 8.25, 8.391875, 8.4])
        for (const fraction of [0, 0.43, 1]) {
          const t = heldTurn(base, span, 6, "angled", fraction);
          expect(t.h.root.toArray()).toEqual(base.root.toArray());
          expect(t.h.tip.toArray()).toEqual(base.tip.toArray());
          expect(t.h.tap.toArray()).toEqual(base.tap.toArray());
          expect(t.h.bore.toArray()).toEqual(base.bore.toArray());
          expect(t.h.first.toArray()).toEqual(base.first.toArray());
          expect(t.h.residual).toBeLessThan(1e-8);
          expect(t.h.choice.tail).toBeGreaterThanOrEqual(1.5);
          expect(t.h.q.valid).toBe(true);
        }
    }
});
it("separates a blocked cut, a linked recovery and a rear deficit", () => {
  const q = heldTurn(anchor, 8, 5.8125);
  expect(q.fails).toEqual(["rear"]);
  expect(q.behindNeed).toBeCloseTo(5.87279, 5);
  const fixed = recoverHeld(anchor, 8, 5.8125, "angled", 0.5, false)!;
  expect(fixed.lengths[3]).toBe(1.75);
  expect(fixed.lengths[2]).toBeCloseTo(1.54395074459, 9);
  expect(fixed.fails).toEqual([]);
  expect(heldRange(anchor, 5.8125).minSpan).toBeCloseTo(8.206114074, 8);
  expect(heldRange(anchor, 5.75).short).toBeCloseTo(0.00578694, 8);
  expect(recoverHeld(anchor, 8, 5.75, "angled", 0.5, false)).toBeNull();
  expect(recoverHeld(anchor, 8, 6, "angled", 0.5, true)).toBeNull();
  expect(recoverHeld(anchor, 8, 6, "square", 0.5, false)).toBeNull();
});
it("refuses a forced offset change and a cut outside the seating range", () => {
  expect(() => heldTurn(anchor, 8.5, 6)).toThrow();
  expect(() =>
    reverse(r, { ...anchor.settings, side: 1 }, low, nearTurn, anchor),
  ).toThrow();
  expect(() =>
    reverse(r, anchor.settings, low, { ...nearTurn, roll: 37 }, anchor),
  ).toThrow();
  const unchangedTail = reverse(
    r,
    anchor.settings,
    low,
    { ...nearTurn, span: 8 },
    anchor,
  );
  expect(unchangedTail.residual).toBeGreaterThan(0.1);
  expect(unchangedTail.q.valid).toBe(false);
});
