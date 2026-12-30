import { it, expect } from "vitest";
import { tandem } from "../../src/pass/tandem";
import { wyeSource } from "../../src/pass/wye-source";
const compare = (b: number, t = 0) => wyeSource(tandem({ a: 111, b }), t);
it("accounts for both 601 print dimensions before claiming the gain", () => {
  const x = compare(133.375);
  expect(x.lookup.margin).toBeCloseTo(-0.00269447756, 9);
  expect(x.print.margin).toBeCloseTo(0.06480552243, 9);
  expect(x.print.heldError).toBeCloseTo(0.02625, 10);
  expect(x.cutChange).toBeCloseTo(-0.02625, 10);
  expect(x.print.feedB).toEqual(x.lookup.feedB);
  expect(x.print.diagB.a).toEqual(x.original.a);
  expect(x.print.diagB.b).not.toEqual(x.original.b);
  expect(x.print.feedA.length - x.lookup.feedA.length).toBeCloseTo(0.0675, 10);
  expect(x.setbackLimit).toBeCloseTo(0.87730552243, 9);
});
it("cancels the second setback without moving the receiver ends", () => {
  for (const b of [132, 133, 133.25, 133.375, 133.5, 134]) {
    const x = compare(b, 1 / 16);
    expect(x.changeAOnly.gap).toBeCloseTo(x.lookup.gap, 10);
    expect(x.changeAOnly.heldError).toBeCloseTo(0, 10);
    expect(x.print.gap - x.lookup.gap).toBeCloseTo(0.0675, 10);
    expect(x.print.main[0].a).toEqual(x.lookup.main[0].a);
    expect(x.print.main[2].b).toEqual(x.lookup.main[2].b);
    expect(x.print.main[2].length).toBeCloseTo(1.5625, 10);
  }
  expect(compare(133.5).print.margin).toBeLessThan(0);
  expect(compare(134).print.gap).toBeCloseTo(-0.31033009654, 9);
});
