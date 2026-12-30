import { expect, it } from "vitest";
import { branchStudy } from "../../src/pass/fixed-b";
import { liftStudy } from "../../src/pass/lift";
const s = liftStudy(branchStudy());
it("covers the continuous quarter inch while keeping the two obstructions distinct", () => {
  const c = s.cover();
  expect(c.status).toBe("excluded");
  expect(c.contact).toBeGreaterThan(0);
  expect(c.grade).toBeGreaterThan(0);
  expect(c.checked).toBe(2 * (c.contact + c.grade) - 1);
  expect(s.cover(8).status).toBe("unfinished");
  expect(s.cover(0).open).toBe(1);
});
it("preserves the top pin as the original and displays the fall shortfall separately", () => {
  expect(s.sample(0).gap).toBeCloseTo(s.mirror.row.over.clearance, 11);
  const p = s.sample(1 / 64);
  expect(p.reserve).toBeGreaterThan(0);
  expect(p.gap).toBeCloseTo(0.000367995, 8);
  expect(p.short).toBeCloseTo(0.000637512, 8);
  expect(p.third).toEqual(s.sample(-1 / 64).third);
  expect(() => s.sample(0.126)).toThrow();
});
