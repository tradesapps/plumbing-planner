import { it, expect } from "vitest";
import { fresh } from "../src/reach/session";
import { wrapMark } from "../src/reach/wrap-mark";

it("reads a quarter wrap and the complementary distance with opposite signs", () => {
  const s = fresh();
  s.pose = { ...s.pose, lead: 1, roll: 90, turn: 90 };
  const a = wrapMark(s, "first", 8);
  const b = wrapMark(s, "last", 7);
  expect(a.mark).toMatchObject({ cw: 6, ccw: 2, nearest: 2, rounded: -90 });
  expect(b.mark!.cw).toBeCloseTo(1.75, 10);
  expect(b.mark!.ccw).toBeCloseTo(5.25, 10);
  expect(wrapMark(s, "first").mark!.distance).toBeCloseTo(
    (19 * Math.PI) / 32,
    10,
  );
  s.pose.trap = 65;
  expect(wrapMark(s, "first", 8).mark!.cw).toBeCloseTo(2, 10);
  expect(wrapMark(s, "last", 8).mark!.ccw).toBeCloseTo(2, 10);
});
it("measures signed errors in the downstream view, preserving locks and pose", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 65, roll: -20, turn: 31 };
  s.locks.pipe = "installed";
  const saved = JSON.stringify(s);
  const a = wrapMark(s, "first", 7.5, 16);
  expect(a.mark!.nearest).toBe(7 / 16);
  expect(a.mark!.error).toBeCloseTo(-1, 10);
  expect(a.state).toBe("installed");
  const b = wrapMark(s, "last", 7.5, 32);
  expect(b.mark!.nearest).toBe(21 / 32);
  expect(b.mark!.error).toBeCloseTo(-0.5, 10);
  expect(JSON.stringify(s)).toBe(saved);
});
it("keeps zero, near seam and half turns unambiguous", () => {
  const s = fresh();
  expect(wrapMark(s, "last").mark).toMatchObject({ cw: 0, ccw: 0, nearest: 0 });
  s.pose.turn = -0.01;
  expect(wrapMark(s, "last").mark!.error).toBeCloseTo(0.01, 10);
  s.pose.turn = -180;
  const half = wrapMark(s, "last", 7.46);
  expect(half.mark!.cw).toEqual(half.mark!.ccw);
  expect(half.mark!.rounded).toBeGreaterThan(180);
});
it("distinguishes missing lead and buried connector and rejects unusable scales", () => {
  const s = fresh();
  s.pose.gap = 0;
  expect(wrapMark(s, "first").mark).toBeNull();
  expect(wrapMark(s, "last").note).toMatch(/Hidden/);
  for (const v of [0, Infinity, NaN, -3, 101])
    expect(() => wrapMark(s, "last", v)).toThrow(/circumference/);
  expect(() => wrapMark(s, "last", 7, 10)).toThrow(/marks/);
});
