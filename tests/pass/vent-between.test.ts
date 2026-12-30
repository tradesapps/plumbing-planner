import { it, expect } from "vitest";
import {
  ventBetween,
  ventChoice,
  betweenPacket,
} from "../../src/pass/vent-choice";
it.each([
  [false, 1.567856, 1.567857],
  [true, 1.570608, 1.570609],
] as const)(
  "recovers a %s allowance target between 1/512 marks",
  (full, lo, hi) => {
    const grid = ventChoice(hi, 512, false);
    expect(grid.best.length).toBe(0);
    expect(grid.close.length > 0).toBe(full);
    const fail = ventBetween(lo, full);
    expect(fail.range.status).toBe("excluded");
    expect(fail.range.open).toBe(0);
    expect(fail.range.checked).toBe(fail.range.removed * 2 - 1);
    expect(fail.range.blockedByVent).toBeGreaterThan(0);
    expect(fail.range.blockedByVent).toBeLessThan(fail.range.removed);
    const q = ventBetween(hi, full);
    expect(q.range.status).toBe("found");
    const t = q.t!;
    expect(t.status).toBe(full ? "conditional" : "allowance");
    expect(Number.isInteger(t.cut * 512)).toBe(false);
    expect(t.over.pass).toBe(true);
    expect(t.q.row.physical.gap).toBeGreaterThan(0);
    expect(t.q.row.extra.reserve > 0).toBe(full);
    if (full) expect(betweenPacket(hi, t.cut).continuous.cut).toBe(t.cut);
    expect(() => betweenPacket(lo, t.cut)).toThrow();
  },
);
it("retains open boxes and never collapses an interruption to a rejection", () => {
  for (const d of [1.5625, 1.570609, 1.571]) {
    const q = ventBetween(d, true, 1);
    expect(q.range.status).toBe("unfinished");
    expect(q.range.open).toBe(2);
  }
  expect(() => ventBetween(NaN, true)).toThrow();
});
it("includes every planted shared wall positive in the continuous search", () => {
  for (const d of [1.5707, 1.571, 1.572, 1.59375]) {
    const x = ventChoice(d, 128, false);
    for (const full of [false, true]) {
      if (x.best.length || (!full && x.close.length))
        expect(ventBetween(d, full).t).toBeTruthy();
    }
  }
});
