import { expect, it } from "vitest";
import {
  reverse,
  nearTurn,
  reverseInput,
  reverseExample,
  checkReverse,
  reversePacket,
} from "../../src/pass/reverse";
import { initial } from "../../src/pass/plumb";
import { exampleWall } from "../../src/pass/vent";
const r = reverseExample(),
  cfg = { ...initial, side: -1 as const, pitch: 0.25 },
  low = reverseInput(r, exampleWall);
const h = reverse(r, cfg, low, nearTurn);
it("reverses the feed without making either sweep level", () => {
  const t = checkReverse(h, "angled", 6);
  expect(h.residual).toBeLessThan(1e-8);
  expect(t.fails).toEqual([]);
  expect(t.status).toBe("conditional");
  expect(h.w.dot(h.b)).toBeCloseTo(0, 11);
  expect(h.b.dot(h.v)).toBeCloseTo(0, 11);
  expect(h.w.dot(h.up)).toBeCloseTo(0, 11);
  for (const a of [h.w, h.b, h.v])
    expect((-12 * a.y) / Math.hypot(a.x, a.z)).toBeCloseTo(0.25, 11);
  expect(h.up.y).toBeGreaterThan(Math.SQRT1_2);
  expect(h.bore.z).toBeCloseTo(low.z, 10);
  expect(t.behindNeed).toBeCloseTo(5.752, 2);
  expect(reversePacket(t).cuts[3]).toBeCloseTo(1.9, 8);
});
it("reports the missing end space separately from the tilted hole", () => {
  const square = checkReverse(h, "square", 6);
  expect(square.fails).toContain("bore");
  expect(square.boreGap).toBeLessThan(-1);
  const closed = checkReverse(h);
  expect(closed.fails).toEqual(["rear"]);
  expect(() => reversePacket(closed)).toThrow();
  expect(
    checkReverse(
      reverse(r, { ...cfg, header: true }, low, nearTurn),
      "angled",
      6,
    ).fails,
  ).toContain("header");
});
it("rejects both a vertical roll and a roll into the next stud", () => {
  for (const roll of [0, 40]) {
    const q = checkReverse(
      reverse(r, cfg, low, { ...nearTurn, roll }),
      "angled",
      6,
    );
    expect(q.stud).toBeLessThan(0);
    expect(q.fails).toContain("stud");
  }
});
it("keeps the takeoff fixed over the downstream station range", () => {
  for (const source of ["table", "print"] as const) {
    const b = reverse(r, { ...cfg, source }, low, nearTurn);
    for (const fraction of [0, 0.333, 1]) {
      const next = reverse(r, { ...cfg, source, fraction }, low, nearTurn);
      expect(checkReverse(next, "angled", 6).fails).toEqual([]);
      expect(next.bore.distanceTo(b.bore)).toBeLessThan(1e-9);
      expect(next.tap.distanceTo(b.tap)).toBeLessThan(1e-9);
      expect(next.tip.distanceTo(b.tip)).toBeLessThan(1e-9);
      expect(next.q.inlet.distanceTo(next.far)).toBeLessThan(1e-8);
    }
  }
});
it("screens the main at the end of the ceiling and keeps the current pitch scope", () => {
  const deeper = { ...r, main: { ...r.main, depth: 6.1 } };
  const t = checkReverse(reverse(deeper, cfg, low, nearTurn), "angled", 6);
  expect(t.ceiling).toBeCloseTo(-0.10038, 4);
  expect(t.fails).toContain("ceiling");
  expect(() => reverse(r, { ...cfg, pitch: 0.5 }, low, nearTurn)).toThrow();
});
