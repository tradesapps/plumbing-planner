import { it, expect } from "vitest";
import { streetBound, headroom } from "../../src/triple/headroom";
import {
  street,
  streetReplay,
  streetPlan,
  type StreetInput,
} from "../../src/triple/street";
import bim from "../../src/triple/bim.json";

const sample: StreetInput = { depth: 5, source: "print", side: 1, short: 3.25 };
it("allows only two initial configurations among the relaxed direct connections", () => {
  const audit = streetBound(32, 5);
  expect(audit.rows.length).toBe(215);
  expect(audit.possible.map((x) => x.prefix)).toEqual([
    ["319", "326 reversed", "326 reversed"],
    ["320", "324", "326 reversed"],
  ]);
  expect(audit.minimum).toBeCloseTo(4.98239363934, 9);
  expect(streetBound(32, 4.98).excluded).toBe(true);
  expect(streetBound(32, 4.985).excluded).toBe(false);
  expect(streetBound(32, 5, "table").excluded).toBe(true);
  expect(streetBound(32, 5, "table").minimum).toBeCloseTo(5.07158578531, 9);
  expect(headroom(32, 5).excluded).toBe(true);
});
it("reproduces the relaxed costs for both data sets with a separate all-triples enumeration", () => {
  for (const source of ["print", "table"] as const) {
    const book = source === "print";
    const { 319: a, 320: b, 323: d, 324: e, 326: f } = bim;
    const regular = [
      [60, book ? 1.25 : a.row.A],
      [45, 1.5],
      [22.5, book ? 0.5 : e.row.A],
    ];
    const direct = [
      [60, book ? 21 / 16 : b.row.A, book ? 35 / 16 : b.row.B],
      [45, book ? 47 / 32 : d.row.A, book ? 17 / 8 : d.row.B],
      [22.5, book ? 11 / 16 : f.row.A, f.row.B],
    ];
    const list = [
      ...regular.map(([angle, x]) => [angle, x, x]),
      ...direct.flatMap(([angle, x, y]) => [
        [angle, x, -y],
        [angle, -y, x],
      ]),
    ];
    const q = (a: number) =>
      Math.max(
        0,
        Math.cos((a * Math.PI) / 180) - Math.sin((a * Math.PI) / 180) / 48,
      );
    const d0 = (a: number, b: number) =>
      a * b < 0 ? Math.abs(a - b) : a + b + 1.5;
    const all = [];
    for (const [a, h, u] of list)
      for (const [b, v, w] of list) {
        if (h < 0 || Math.max(u, v) < 0) continue;
        const initial = 1.5 + 2 / 3 + h + q(a) * d0(u, v);
        if (a + b > 88) {
          all.push(initial);
          continue;
        }
        for (const [, t] of list)
          if (Math.max(w, t) > 0) all.push(initial + q(a + b) * d0(w, t));
      }
    all.sort((a, b) => a - b);
    const audit = streetBound(32, 5, source);
    expect(all.length).toBe(audit.rows.length);
    all.forEach((n, i) => {
      expect(audit.rows[i].depth).toBeLessThanOrEqual(n);
      expect(audit.rows[i].depth).toBeCloseTo(n, 9);
    });
  }
});
it("holds both endpoints, direct insertions, bore and pitch in either lateral order", () => {
  for (const side of [-1, 1] as const) {
    const { plan, check: k } = street({ ...sample, side });
    expect(plan.cuts.slice(1, 3)).toEqual([null, null]);
    expect(k.error).toBeLessThan(1e-10);
    expect(k.direction).toBeLessThan(1e-10);
    expect(k.grade && k.screened).toBe(true);
    expect(k.centers[0].distanceTo(k.centers[1])).toBeCloseTo(2.75, 10);
    expect(k.centers[1].distanceTo(k.centers[2])).toBeCloseTo(2.1875, 10);
    expect(k.pairs.margin).toBeCloseTo(0.25, 9);
    expect(k.deckGap).toBeCloseTo(
      side === 1 ? 0.006005860135875 : 0.0054581,
      5,
    );
    expect(k.bay).toBeCloseTo(k.deckGap, 10);
    expect(k.centers[0].x).toBe(36);
    expect(k.axes[3].x * side).toBeGreaterThan(0.38);
  }
});
it("separates touching the deck from closing and never silently substitutes Revit", () => {
  const revit = street({ ...sample, source: "table" });
  expect(revit.check.closes).toBe(true);
  expect(revit.check.deckGap).toBeCloseTo(-0.083183, 5);
  expect(revit.check.screened).toBe(false);
  expect(
    street({ ...sample, depth: 5.125, source: "table" }).check.screened,
  ).toBe(true);
  expect(street({ ...sample, short: 5 }).check.screened).toBe(true);
  expect(street({ ...sample, short: 5, side: -1 }).check.screened).toBe(false);
  const build = streetPlan(sample);
  expect(streetReplay({ ...sample, source: "table" }, build).closes).toBe(
    false,
  );
  build.cuts[0]! += 0.01;
  expect(streetReplay(sample, build).closes).toBe(false);
  build.cuts[1] = 0;
  expect(() => streetReplay(sample, build)).toThrow();
  expect(() => street({ ...sample, short: NaN })).toThrow();
});
it("retains the unknown band between the proof and the first positive", () => {
  for (const source of ["print", "table"] as const)
    for (const side of [-1, 1] as const) {
      const near = street({ ...sample, side, source, short: 3.125 });
      const depth = 5 - near.check.deckGap;
      expect(depth - streetBound(32, 5, source).minimum).toBeLessThan(0.013);
      expect(streetBound(32, depth - 0.001, source).excluded).toBe(false);
      expect(
        street({ ...near.input, depth: depth - 0.001 }).check.screened,
      ).toBe(false);
      expect(
        street({ ...near.input, depth: depth + 0.001 }).check.screened,
      ).toBe(true);
    }
});
