import { expect, it } from "vitest";
import { crawl, type Crawl } from "../src/forecast/crawl";
const demo: Crawl = {
  kitchen: { wall: { x: 8, z: 60 }, trap: { x: -2, z: 60 }, height: 16 },
  vanity: { wall: { x: 72, z: 88 }, trap: { x: 72, z: 78 }, height: 20 },
  shower: { x: 40, z: 28 },
  closet: { x: 72, z: 12 },
  joistBottom: -12,
  phase: 0,
};
it("keeps the intentional water seal out of the straight runs", () => {
  const r = crawl(demo);
  expect(r.lines[1].points[1].y).toBeCloseTo(r.headS - 2.5);
  expect(r.lines[2].legs[0].run).toBeCloseTo(
    Math.hypot(32, 32) - 7.34375 / Math.hypot(1, 1 / 48),
  );
  expect(r.lines[3].legs[1].run).toBe(80);
  for (const l of r.lines.flatMap((l) => l.legs)) {
    if (l.run) expect(l.slope).toBeCloseTo(0.25);
    else expect(l.fall).toBeGreaterThan(0);
  }
  expect(r.tees.map((t) => t.y).slice(1)).toEqual([-17, -24, -31]);
  expect(Math.min(...r.clear, ...r.free)).toBeGreaterThan(0);
});
it("moves the joist grid independently from the pipe", () => {
  const a = crawl(demo),
    b = crawl({ ...demo, phase: 8 });
  expect(b.lines).toEqual(a.lines);
  expect(a.checks.every((c) => c.margin > 0)).toBe(true);
  expect(b.checks.every((c) => c.margin < 0)).toBe(true);
  expect(a.crossings).toEqual([2, 4, 4]);
  expect(a.windows).toEqual([
    [0, 4.75],
    [11.25, 16],
  ]);
});
it("deepens the three lower tees together and preserves kitchen entry", () => {
  const a = crawl(demo),
    b = crawl({ ...demo, joistBottom: -14 });
  expect(a.lines[0]).toEqual(b.lines[0]);
  expect(a.headW - b.headW).toBeCloseTo(2);
  expect(() => crawl({ ...demo, shower: demo.kitchen.wall })).toThrow();
});
