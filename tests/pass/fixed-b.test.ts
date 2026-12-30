import { it, expect } from "vitest";
import { branchStudy, branchPacket } from "../../src/pass/fixed-b";
const site = branchStudy();
it("holds all ten offset stops when solving the rest at a fixed elevation", () => {
  for (const { fixed, free } of site.marks) {
    expect(fixed.over.pipes).toEqual(site.original.over.pipes);
    expect(fixed.station.y).toBeCloseTo(site.datum + fixed.shift, 10);
    expect(fixed.t.q.row.posts.map((p) => p.p)).toEqual(
      site.original.q.row.posts.map((p) => p.p),
    );
    expect(fixed.t.q.row.fixed.start).toEqual(site.original.q.row.fixed.start);
    expect(fixed.station).toEqual(free.station);
    expect(fixed.cut).toBe(free.cut);
    expect(free.over.pipes).not.toEqual(site.original.over.pipes);
  }
});
it("distinguishes a B collision, a wood conflict and a missing allowance", () => {
  expect(site.at(0, true).status).toBe("collision");
  expect(site.at(0, true).over.clearance).toBeCloseTo(-0.0001422, 7);
  expect(site.at(0, false).status).toBe("conditional");
  expect(site.nearest(0, true)?.shift).toBe(-1 / 64);
  expect(site.at(-1 / 16, true).status).toBe("allowance");
  expect(site.at(-1 / 8, true).status).toBe("wood");
  expect(
    site.marks.filter((m) => m.fixed.status === "conditional"),
  ).toHaveLength(2);
  expect(
    site.marks.filter((m) => m.free.status === "conditional"),
  ).toHaveLength(4);
});
it("inverts height for planted link lengths rather than snapping the stack", () => {
  for (let i = 0; i <= 80; i++) {
    const cut = 4.45 + (0.35 * i) / 80;
    const y = site.site.trial(cut, i).q.row.fixed.fitting!.join.y;
    expect(site.at(y - site.datum, true).cut).toBeCloseTo(cut, 10);
  }
  expect(() => site.at(0.2, true)).toThrow();
});
it("exports only passing geometry with matching frozen stops", () => {
  for (const s of [0, -1 / 8, -1 / 16])
    expect(() => branchPacket(s, true)).toThrow();
  const a = branchPacket(-1 / 64, true),
    b = branchPacket(-1 / 32, true);
  expect(a.pins).toEqual(b.pins);
  expect(a.pins.rigidOffset).toEqual(a.crossingB.pipes);
  expect(a.crossingB.seating).toBeUndefined();
  expect(branchPacket(0, false).pins.rigidOffset).toBeUndefined();
});
