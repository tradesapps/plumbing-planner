import { it, expect } from "vitest";
import { ventChoice, ventPacket } from "../../src/pass/vent-choice";
it("finds a shared setting between marks without shifting a stud face or held pipe", () => {
  const held = ventChoice(1.571, 512, true);
  expect(held.trials).toHaveLength(1);
  expect(held.initial.status).toBe("crossing");
  const coarse = ventChoice(1.571, 16, false);
  expect(coarse.best).toHaveLength(0);
  expect(coarse.close).toHaveLength(2);
  const fine = ventChoice(1.571, 512, false);
  expect(fine.best).toHaveLength(7);
  expect(fine.close).toHaveLength(47);
  const a = fine.selected.q.row;
  const h = held.initial.q.row;
  expect(a.fixed.start).toEqual(h.fixed.start);
  expect(a.fixed.base.t.seat).toEqual(h.fixed.base.t.seat);
  expect(a.fixed.seat).not.toEqual(h.fixed.seat);
  expect(a.posts.map((p) => p.p)).toEqual(h.posts.map((p) => p.p));
  expect(a.fixed.fitting!.join.y).not.toBe(h.fixed.fitting!.join.y);
  expect(fine.selected.over.clearance).toBeGreaterThan(0);
  expect(fine.selected.score).toBeCloseTo(0.00017557944, 9);
  expect(fine.selected.seat?.pass).toBe(true);
});
it("reports an allowance-only result without promoting it to a full one", () => {
  const x = ventChoice(1.57, 512, false);
  expect(x.best).toHaveLength(0);
  expect(x.close).toHaveLength(36);
  expect(x.selected.q.row.physical.gap).toBeGreaterThan(0);
  expect(x.selected.q.row.extra.reserve).toBeLessThan(0);
  expect(x.selected.seat?.pass).toBe(true);
});
it("retains the baseline witness when the vent is held with enough depth", () => {
  const x = ventChoice(1.59375, 16, true);
  expect(x.selected.cut).toBe(4.625);
  expect(x.selected.status).toBe("conditional");
  expect(x.selected.q.row.fixed.seat).toEqual(x.base.row.fixed.seat);
});
it("replays only the selected passing mark on the stated grid and respects both vent pins", () => {
  const fine = ventChoice(1.571, 512, false);
  const pass = ventPacket(1.571, 512, false, fine.selected.i);
  expect(pass.samples.cut).toEqual(fine.selected.cut);
  expect(pass.samples.station).toEqual(fine.selected.q.row.fixed.fitting!.join);
  expect(pass.pins.vent).toBeUndefined();
  expect(() => ventPacket(1.571, 512, false, fine.close[0].i)).toThrow();
  expect(() => ventPacket(1.571, 16, false, fine.selected.i)).toThrow();
  expect(() => ventPacket(1.571, 512, true, fine.selected.i)).toThrow();
  const kept = ventPacket(1.59375, 16, true, 0);
  expect(kept.pins.vent).toEqual([
    fine.initial.q.row.fixed.seat,
    fine.initial.q.row.fixed.end,
  ]);
  expect(kept.pins.fixedFeed).toEqual(pass.pins.fixedFeed);
  expect(kept.pins.initialB).toEqual(pass.pins.initialB);
});
