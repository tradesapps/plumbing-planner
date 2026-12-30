import { it, expect } from "vitest";
import {
  angleCheck,
  control,
  drawn,
  separatingSpan,
  required,
} from "../../src/pass/port-angle";
it("reports the angle between outward rays and the complementary flow turn", () => {
  const r = angleCheck(control(true, 12, 0));
  expect(r.angle).toBeCloseTo(91.1934894, 6);
  expect(r.flow).toBeCloseTo(88.8065106, 6);
  expect(r.pitched).toBe(true);
  expect(r.square).toBe(false);
});
it("ignores order, translation and rigid rotation", () => {
  const r = control(false, 2, 0);
  r.ports = [
    { start: [-11, 2, 3], out: [-8, 6, 3] },
    { start: [4, 8, 2], out: [8, 5, 0] },
  ];
  expect(angleCheck(r).angle).toBeCloseTo(90, 10);
  r.ports.reverse();
  expect(angleCheck(r).square).toBe(true);
});
it("distinguishes point reading error from an allowable joint angle", () => {
  const wide = angleCheck(control(true, 3, 1 / 32));
  expect(wide.square && wide.pitched).toBe(true);
  const long = angleCheck(control(true, 12, 1 / 32));
  expect(long.square).toBe(false);
  expect(long.delta).toBeCloseTo(0.5968337, 5);
  expect(separatingSpan(1 / 32)).toBeGreaterThan(12);
  expect(separatingSpan(1 / 32)).toBeLessThan(12.01);
  expect(angleCheck(control(false, 24, 1 / 32)).pitched).toBe(false);
});
it("rejects uncertain or wrong-size axis records", () => {
  expect(() => angleCheck(control(true, 1, 0.5))).toThrow();
  expect(() => angleCheck({ ...control(false, 1, 0), sizeIn: 1.5 })).toThrow();
  expect(() =>
    angleCheck({ ...control(false, 1, 0), kind: "lookup" }),
  ).toThrow();
  expect(() =>
    angleCheck({ ...control(false, 1, 0), ports: [{}, {}] }),
  ).toThrow();
});
it("does not turn conflicting pixel samples into connector dimensions", () => {
  expect(drawn(1)).toBeNull();
  expect(drawn(1.25)?.pitched).toBe(true);
  expect(drawn(1.25)?.square).toBe(false);
  expect(drawn(1.5)?.square).toBe(true);
  expect(drawn(1.5)?.pitched).toBe(true);
  expect(drawn(2)?.angle).toBeCloseTo(90.84244, 5);
  expect(drawn(2)!.lo).toBeLessThan(90);
  expect(drawn(2)!.hi).toBeGreaterThan(required);
});
