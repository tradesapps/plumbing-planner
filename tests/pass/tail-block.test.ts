import { it, expect } from "vitest";
import { branchStudy } from "../../src/pass/fixed-b";
import { tailBlock } from "../../src/pass/tail-block";
const s = branchStudy();
it("rules out both terminal yaws for a full straight or an earlier corner through the same stud", () => {
  const r = tailBlock(s, false);
  expect(r.status).toBe("excluded");
  expect(r.hole).toBeGreaterThan(0);
  expect(r.both).toBeGreaterThan(0);
  expect(r.open).toBe(0);
});
it("does not discard the rotated witness or a branch left open by the work limit", () => {
  expect(tailBlock(s, false, 0).open).toBe(2);
  expect(tailBlock(s, false, 1).status).toBe("unfinished");
  const r = tailBlock(s, true, 128);
  expect(r.status).toBe("unfinished");
  expect(s.at(0, true, 0.257).status).toBe("conditional");
});
import { tailExample } from "../../src/pass/tail-block";
it("allows a cap in the existing bore and checks all nearby attempted turns against B", () => {
  const t = tailBlock(s, false);
  expect(t.maxX).toBeGreaterThan(25.84);
  expect(t.maxX).toBeLessThan(25.842);
  for (const x of [24.6, 25, 25.25, 25.8, t.maxX])
    for (const p of [0.25, 0.255, 0.26]) {
      const v = tailExample(t, p, x);
      expect(v.gap).toBeLessThan(0);
      expect(v.straight).toBeLessThan(0);
      if (x > 25.25) expect(v.wall).toBeGreaterThan(0);
    }
  const other = tailBlock(s, true, 2);
  expect(tailExample(other, 0.257, 25).straight).toBeCloseTo(
    s.at(0, true, 0.257).over.clearance,
    10,
  );
});
