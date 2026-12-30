import { it, expect } from "vitest";
import { sites, minGrade } from "../../src/study/site";
import { inspect } from "../../src/study/search";
import { exclude, verify } from "../../src/study/proof";
import { openingLimit } from "../../src/study/threshold";
import { slice } from "../../src/wall/section";

it("checks the opening limit from both sides with the separate band proof", () => {
  for (const offset of [-0.13, -0.055, 0, 0.035, 0.053, 0.071, 0.129, 0.19]) {
    const site = { ...sites.wider, offset };
    for (const reserve of [true, false]) {
      const q = openingLimit(site, reserve);
      expect(q.grade).toBeGreaterThanOrEqual(minGrade);
      const low = { ...site, diameter: Math.floor(q.diameter * 1e6 - 1) / 1e6 };
      const high = { ...site, diameter: Math.ceil(q.diameter * 1e6 + 1) / 1e6 };
      const proof = exclude(low, !reserve)!;
      expect(verify(low, proof)).toBe(true);
      expect(exclude(high, !reserve)).toBeNull();
      const c = inspect(high, q.grade, q.station);
      expect(c.check[reserve ? "reserve" : "physical"][0]).toBeCloseTo(
        (high.diameter - q.diameter) / 2,
        9,
      );
    }
  }
});
it("accounts for the center step even when both layers clear separately", () => {
  const q = openingLimit({ ...sites.narrow, offset: 0.05 });
  expect(q.grade).toBeCloseTo(minGrade, 10);
  expect(q.diameter).toBeCloseTo(2.5 * Math.hypot(1, minGrade / 12) + 0.05, 10);
});
it("shows both bore centers in the axial section and reports the limiting layer", () => {
  const m = inspect(sites.eccentric, 0.36, 24).model;
  const s = slice(m, false);
  expect(s.boards[1].offset).toBeCloseTo(0.055, 12);
  expect(s.item.radialGap).toBeCloseTo(
    Math.min(m.bores[0].radialGap, m.bores[1].radialGap),
    11,
  );
});
