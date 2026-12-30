import { it, expect } from "vitest";
import { gapLimit, testGap } from "../../src/triple/gap-limit";
import { visible } from "../../src/triple/exposed";
import type { Challenge } from "../../src/triple/return-batch";
import b from "./returns/B-inputs.json";
function job(id: string, source: "print" | "family"): Challenge {
  const q = (b as Challenge[]).find((q) => q.id === id)!;
  return { ...q, s: { ...q.s, source } };
}
it("distinguishes a smaller working preference from a seating exclusion", () => {
  for (const id of ["B26", "B29"]) {
    const print = gapLimit(job(id, "print"));
    expect(print.status).toBe("bounded");
    expect(print.lower!).toBeGreaterThan(0.036);
    expect(print.upper!).toBeLessThan(0.041);
    expect(print.upper! - print.lower!).toBeLessThan(0.001);
    expect(print.p!.check.agrees).toBe(true);
    expect(print.p!.clearance.separate).toBe(true);
    const family = gapLimit(job(id, "family"));
    expect(family.status).toBe("excluded");
    expect(family.lower).toBeNull();
    expect(family.p).toBeNull();
    expect(family.blocked!.tested).toHaveLength(27);
  }
});
it("replays a lower bound at the original terminals and proves the upper bound in all orders", () => {
  const q = job("B05", "family"),
    g = gapLimit(q);
  expect(g.lower).toBeGreaterThan(0.115);
  expect(g.upper).toBeLessThan(0.117);
  expect(g.p!.s.end).toEqual(q.s.end);
  expect(visible(g.p!)).toBe(g.lower);
  expect(testGap(q, g.upper!).status).toBe("excluded");
  expect(gapLimit(job("B05", "print")).lower!).toBeGreaterThan(0.35);
});
it("never turns an unfinished work interval into an exclusion", () => {
  const q = job("B05", "family");
  expect(gapLimit(q, 8, 0)).toMatchObject({
    status: "open",
    p: null,
    lower: null,
    upper: null,
  });
  const g = gapLimit(job("B05", "print"), 10);
  expect(g.status).toBe("open");
  expect(g.p).toBeTruthy();
  expect(g.upper!).toBeGreaterThan(g.lower!);
  expect(() => testGap(q, Number.NaN)).toThrow();
});
