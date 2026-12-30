import { expect, it } from "vitest";
import {
  centered,
  translated,
  gauge,
  capacity,
  uncertainty,
} from "../../src/pass/gauge";
import { gaugeTrial, observation } from "../../src/pass/gauge-trial";
import { inspectBore } from "../../src/shower/opening";
const t = gaugeTrial();
it("keeps the seated pipe in place when the hole moves", () => {
  const before = t.trial.h.tip.clone();
  const q = gauge(t, centered);
  expect(q.physical).toBeCloseTo(0.1125, 10);
  expect(q.reserve).toBeCloseTo(0.05, 10);
  const d = translated(centered, 0, -0.0625);
  const shift = 0.0625 * Math.sqrt(1 - t.trial.h.up.z ** 2);
  const a = gauge(t, d);
  expect(a.status).toBe("allowance");
  expect(a.physical).toBeCloseTo(0.1125 - shift, 10);
  expect(a.reserve).toBeCloseTo(0.05 - shift, 10);
  expect(gauge(t, translated(centered, 0, -0.125)).status).toBe("contact");
  expect(gauge(t, translated(centered, 0, 0.07)).status).toBe("frame");
  expect(t.trial.h.tip).toEqual(before);
});
it("catches a tilted hole whose midpoint agrees exactly", () => {
  const a = gauge(t, observation(0, 0, 0.25));
  expect(
    a.top.clone().lerp(a.bottom, 0.5).distanceTo(t.trial.h.bore),
  ).toBeLessThan(1e-9);
  expect(a.physical).toBeCloseTo(-0.0420346593, 9);
  expect(a.status).toBe("contact");
  expect(gauge(t, observation(0, 0, -0.25)).physical).toBeGreaterThan(0);
});
it("reduces to the earlier vertical cylinder result for a plumb hole", () => {
  const { lower, upper, h, slab } = t.trial;
  for (const dx of [-0.03, 0.12])
    for (const dz of [0.03, -0.1]) {
      const center = h.bore.clone();
      center.x += dx;
      center.z += dz;
      const delta = (p: typeof lower) => ({
        x: center.x - p.x,
        z: center.z - p.z,
      });
      const q = gauge(t, {
        bottom: delta(lower),
        top: delta(upper),
        diameter: 2.125,
      });
      const test = inspectBore(
        { center, id: "b", diameterIn: 2.125 },
        slab,
        h.root,
        h.up,
        1.9,
        0.125,
      );
      expect(q.physical).toBeCloseTo(test.radialGap, 10);
      expect(q.reserve).toBeCloseTo(test.diameterMargin / 2, 10);
    }
});
it("includes every translation in the bound and detects a change either side of it", () => {
  const b = capacity(t, centered);
  expect(b.reserve).toBeCloseTo(0.039242789, 8);
  expect(b.physical).toBeCloseTo(gauge(t, centered).edge, 9);
  expect(
    uncertainty(t, centered, b.reserve! - 0.000001).reserve,
  ).toBeGreaterThan(0);
  expect(uncertainty(t, centered, b.reserve! + 0.000001).reserve).toBeLessThan(
    0,
  );
  const reading = observation(0.03, -0.01, -0.08);
  const bound = uncertainty(t, reading, 0.05);
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const a = gauge(t, translated(reading, i / 100, j / 100));
      for (const k of ["physical", "reserve", "frame"] as const)
        expect(a[k]).toBeGreaterThanOrEqual(bound[k] - 1e-9);
    }
  expect(() => uncertainty(t, centered, -0.1)).toThrow();
});
