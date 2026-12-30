import { it, expect } from "vitest";
import { surveyBarrier } from "../../src/pass/barrier";
it("distinguishes missing grade from the extra datum error in subtracting two marks", () => {
  const two = surveyBarrier(134, 0, 0.25, 0.25, false, false),
    single = surveyBarrier(134, 0, 0.25, 0.25, true, false);
  expect(two.closed).toBe(false);
  expect(single.closed).toBe(true);
  expect(two.tailMax).toBe(10.5);
  expect(single.tailMax).toBe(10.25);
  expect(single.gap).toBeCloseTo(0.12777585, 7);
});
it("admits a wider range only with a continuous downstream segment", () => {
  const short = surveyBarrier(134, 0.25, 0.25, 0.25, true, false);
  const longer = surveyBarrier(134, 0.25, 0.25, 0.25, true, true);
  expect(short.earlier).toBe("open");
  expect(longer.earlier).toBe("barrier");
  expect(longer.closed).toBe(true);
  expect(longer.far - short.far).toBeCloseTo(9.75, 9);
  expect(surveyBarrier(134, 1, 0.25, 0.25, true, true).closed).toBe(false);
});
it("keeps equality open and refuses a nonexistent end", () => {
  const gap = 144 - 10.38 / Math.hypot(1, 1 / 48);
  expect(surveyBarrier(gap + 0.25, 0, 0.25, 0.25, true, true).later).toBe(
    "open",
  );
  expect(() => surveyBarrier(141, 0.125, 0.5, 0.5, false, true)).toThrow();
});
