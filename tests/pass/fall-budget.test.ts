import { it, expect } from "vitest";
import { demo, exact } from "../../src/pass/receiver";
import { fallBudget } from "../../src/pass/fall-budget";
import { field } from "../../src/pass/field";

const s = demo();
it("checks the whole sequence at once instead of adding two separate deficits", () => {
  const b = fallBudget(s, 0, 2, "print")!;
  expect(b.across).toBe(33.5);
  expect(b.bare).toBeCloseTo(
    4.5 - 0.0625 + (33.5 + 42 - 0.0625) / 48 - 5.25,
    9,
  );
  expect(b.bare).toBeGreaterThan(0.759);
  expect(b.first).toBeCloseTo(0.023865878, 8);
  expect(b.wye).toBeCloseTo(0.02841833, 7);
  expect(b.withFittings).toBeCloseTo(0.811399, 6);
  expect(fallBudget(s, 0, 2, "table")!.raw).toBeCloseTo(0.8148662, 6);
  const relaxed = { ...exact, centerError: 0.3125, mainError: 0.3125 };
  const f = field(s, 2, 144, relaxed);
  expect(f.multi.faces.faces.shortfall).toBeLessThan(0);
  expect(f.rows.every((h) => h.through! < 0)).toBe(true);
  expect(
    fallBudget(s, 0, 2, "print", relaxed)!.withoutFittings,
  ).toBeGreaterThan(0.134);
});
it("distinguishes uncertainty in a single crossing from a real change in route assumptions", () => {
  const one = fallBudget(s, 2, 2, "print", { ...exact, mainError: 0.125 })!;
  expect(one.withoutFittings).toBeLessThan(0);
  expect(one.withFittings).toBeGreaterThan(0.0197);
  expect(one.raw).toBeCloseTo(0.14473213, 7);
  expect(
    fallBudget(s, 2, 2, "table", {
      ...exact,
      centerError: 0.125,
      mainError: 0.125,
    })!.withFittings,
  ).toBeLessThan(0);
});
it("is independent of downstream length or the absolute level datum", () => {
  for (const sign of [-1, 1] as const) {
    const r = {
      ...s,
      boresZ: 80,
      main: { ...s.main, z: 80 + sign * 42, sign },
    };
    const original = fallBudget(r, 0, 2, "print")!;
    const offset = {
      ...r,
      main: { ...r.main, depth: r.main.depth + 1, length: 68 },
      section: {
        ...r.section,
        gates: r.section.gates.map((h) => ({ ...h, depth: h.depth + 1 })),
      },
    };
    expect(fallBudget(offset, 0, 2, "print")!.raw).toBeCloseTo(original.raw, 9);
    expect(original.bare).toBeCloseTo(0.75911458, 7);
  }
});
it("keeps the estimate below sampled axial costs, clipping uncertifiable overhead to zero", () => {
  for (const diameter of [2.375, 2.5, 2.75, 4, 5]) {
    for (const grade of [0.25, 0.375, 0.5]) {
      const site = {
        ...s,
        section: {
          ...s.section,
          grade,
          gates: s.section.gates.map((h) => ({ ...h, diameter })),
        },
      };
      const b = fallBudget(site, 0, 2, "print")!;
      const g = grade / 12;
      for (let j = 1; j < 100; j++) {
        const t = Math.atan(g),
          pitch = t + j * 0.002;
        const forward =
          (Math.SQRT1_2 - Math.sin(pitch) * Math.sin(t)) / Math.cos(t);
        const wye = 4.65625 * (Math.sin(pitch) - g * forward);
        const drift = (diameter - 2.375) / 1.5;
        const angle = Math.atan((Math.min(drift, 1) * j) / 100);
        const first =
          1.25 * (Math.sin(pitch) - g * Math.sin(angle) * Math.cos(pitch));
        expect(wye).toBeGreaterThanOrEqual(b.wye);
        expect(first).toBeGreaterThanOrEqual(b.first);
      }
    }
  }
});
it("rejects the wrong order or a non-pipe allowance and separates insufficient bore size", () => {
  expect(() => fallBudget(s, 2, 0, "print")).toThrow();
  expect(() =>
    fallBudget(s, 0, 2, "print", { ...exact, extra: 0.125 }),
  ).toThrow();
  expect(
    fallBudget(
      {
        ...s,
        section: {
          ...s.section,
          gates: s.section.gates.map((h) => ({ ...h, diameter: 2 })),
        },
      },
      0,
      2,
      "print",
    ),
  ).toBeNull();
});
