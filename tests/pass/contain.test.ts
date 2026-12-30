import { it, expect } from "vitest";
import { demo, exact } from "../../src/pass/receiver";
import { connection, defaults } from "../../src/pass/connection";
import { enclose, reuseBound } from "../../src/pass/contain";
import { probeReturn } from "../../src/pass/bay-return";
const site = demo();
it("excludes every containing circle up to one third of depth even before adding fittings", () => {
  const r = reuseBound(site);
  expect(r.maximum).toBeCloseTo(9.25 / 3, 10);
  expect(r.bound!.bare).toBeCloseTo(0.1636284722, 9);
  expect(r.bound!.withFittings).toBeGreaterThan(r.bound!.bare);
  expect(reuseBound(site, { extra: 0.125 }).bound!.bare).toBeCloseTo(
    0.22743056,
    7,
  );
  expect(
    reuseBound(site, { allowance: { ...exact, mainError: 0.125 } }).bound!
      .withoutFittings,
  ).toBeGreaterThan(0.038);
  expect(
    reuseBound(site, {
      allowance: { ...exact, centerError: 0.125, mainError: 0.125 },
    }).bound!.withoutFittings,
  ).toBeLessThan(0);
  expect(reuseBound(site, { maximum: 2.49 }).fitsSize).toBe(false);
  expect(reuseBound(site, { maximum: 2.5 }).bound!.bare).toBeCloseTo(
    0.75911458,
    7,
  );
  expect(() => reuseBound(site, { extra: -0.125 })).toThrow();
});
it("does not overstate exclusion at the analytic limit", () => {
  const g = 1 / 48;
  const min = 2.4375 + (0.0 + 4.5 - 5.25 + g * (33.5 + 42)) / (1 + g);
  expect(
    reuseBound(site, { maximum: min }).bound!.withoutFittings,
  ).toBeLessThanOrEqual(0);
  expect(
    reuseBound(site, { maximum: min - 1e-5 }).bound!.withoutFittings,
  ).toBeGreaterThan(0);
});
it("contains the full circular opening and both oblique face sections", () => {
  for (const s of ["print", "table"] as const)
    for (const extra of [0, 0.125]) {
      const p = connection(site, { ...defaults, source: s }).plan;
      const rows = enclose(site, p, extra);
      expect(rows.map((r) => r.status)).toEqual([
        "oversize",
        "oversize",
        "contained",
      ]);
      for (const q of rows) {
        const { old, choice: c, minimum, sufficient } = q;
        expect(minimum).toBeLessThanOrEqual(sufficient);
        expect(sufficient - minimum).toBeLessThan(0.0003);
        expect(
          Math.hypot(c.z - old.z, c.depth - old.depth) + old.radius,
        ).toBeLessThanOrEqual(c.radius + 1e-11);
        const u = p.axes.u;
        for (const a of q.faces)
          for (let j = 0; j < 360; j++) {
            const t = (j * Math.PI) / 180;
            const z = Math.cos(t),
              d = Math.sin(t);
            const k = a.radius / Math.sqrt(1 - (u.z * z - u.y * d) ** 2);
            expect(
              Math.hypot(a.z + k * z - c.z, a.depth + k * d - c.depth),
            ).toBeLessThanOrEqual(c.radius + 1e-9);
          }
      }
    }
});
it("never excludes independently sampled actual routes retaining old openings", () => {
  let recovered = 0;
  for (let i = 0; i < 60; i++) {
    const q = connection(site, {
      ...defaults,
      scenario: "centers",
      cut: 1.5 + 0.025 * i,
    });
    const gates = q.site.section.gates.map((h, j) => ({
      ...h,
      diameter: 2.75,
      depth: h.depth + 0.06 * Math.cos(i + j),
    }));
    const actual = { ...site, section: { ...site.section, gates } };
    const r = probeReturn(actual, 1, "print");
    if (!r.plan) continue;
    recovered++;
    const original = {
      ...site,
      section: {
        ...site.section,
        gates: gates.map((h, j) => ({
          ...h,
          diameter: 2.5,
          depth: h.depth + 0.125 * Math.sin(2 * i + j),
        })),
      },
    };
    const a = reuseBound(original, { maximum: 2.75 });
    expect(a.bound!.withFittings).toBeLessThanOrEqual(0);
  }
  expect(recovered).toBe(60);
});
