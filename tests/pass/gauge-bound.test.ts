import { expect, it } from "vitest";
import { gaugeTrial, observation } from "../../src/pass/gauge-trial";
import { gauge, centered } from "../../src/pass/gauge";
import { passage, variable } from "../../src/pass/gauge-bound";
import { refit } from "../../src/pass/refit";
import { elbows, riser } from "../../src/pass/riser";
import { checkReverse, reverse } from "../../src/pass/reverse";
const t = gaugeTrial(),
  h = t.trial.h;
const skew = (d: number) => gauge(t, observation(0, 0, d));
it("excludes physical passage without mistaking an incomplete contraction for a proof", () => {
  const q = skew(0.25);
  for (const source of ["table", "print"] as const)
    for (const size of [variable, undefined]) {
      const a = passage(h, q, 1 / 32, source, "pipe", size);
      expect(a.why).toBe("x");
      expect(a.short).toBeGreaterThan(0);
      expect(passage(h, q, 0, source, "pipe", size, 0).why).toBe("open");
    }
  expect(passage(h, skew(-0.25), 0, "table", "pipe", variable).why).toBe(
    "open",
  );
});
it("can exclude the extra diameter while a physical witness exists", () => {
  const q = skew(0.125);
  expect(q.physical).toBeGreaterThan(0.03);
  expect(q.reserve).toBeLessThan(0);
  expect(passage(h, q, 0, "table", "allowance", variable).why).toBe("x");
  expect(passage(h, q, 0, "table", "pipe", variable).why).toBe("open");
});
it("keeps the previously recovered off-center solutions possible", () => {
  for (const m of [
    observation(0, -0.25, 0),
    observation(0.21875, 0, 0),
    observation(0.1875, -0.125, -0.03125),
  ]) {
    const r = refit(t, m, 0);
    expect(r.clear).toBeGreaterThan(0);
    for (const size of [undefined, variable])
      expect(passage(h, r.fixed, 0, "table", "allowance", size).why).toBe(
        "open",
      );
  }
});
it("does not exclude known placements for either offset, span, source or roll sign", () => {
  let count = 0;
  for (const side of [-1, 1] as const)
    for (const source of ["print", "table"] as const)
      for (const roll of [-40.25, 37.98, 39.5, 41.05])
        for (const span of [8, 8.42, 9.13, 10])
          for (const tail of [1.5, 1.63, 1.99]) {
            const a = reverse(h.r, { ...h.settings, side, source }, h.low, {
              span,
              tail,
              roll,
            });
            const s = checkReverse(a, "angled", 9);
            const row = elbows(a)
              .map((e) => riser(s, e, false))
              .find((x) => x.pass);
            if (!row) continue;
            const q = gauge(row, centered);
            for (const size of [undefined, variable])
              expect(passage(a, q, 0, source, "allowance", size).why).toBe(
                "open",
              );
            count++;
          }
  expect(count).toBeGreaterThan(24);
});
