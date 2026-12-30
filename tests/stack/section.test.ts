import { it, expect } from "vitest";
import { dimensions } from "../../src/stack/parts";
import {
  section,
  matching,
  layout,
  review,
  replay,
  lengths,
  held,
} from "../../src/stack/section";
const base = { source: "print" as const, pitch: matching };
const original = layout(section, base);
it("holds the two separate upper and lower tee datums", () => {
  const d = dimensions("print");
  expect(d.branch).toBe(2.3125);
  expect(d.up).toBe(1.28125);
  expect(d.down + d.up).toBe(3.59375);
  expect(original.ports.lower.y).toBeCloseTo(6.25, 9);
  expect(original.cuts.link.length).toBeCloseTo(
    24 - 32 / 48 - 6.25 - 3.59375,
    9,
  );
});
it("quantifies real cut differences without moving any virtual centers", () => {
  const other = layout(section, { ...base, source: "revit" });
  expect(other.ports.lower.equals(original.ports.lower)).toBe(true);
  expect(other.cuts.link.length - original.cuts.link.length).toBeCloseTo(
    -0.09625,
    10,
  );
  expect(other.cuts.washer.length - original.cuts.washer.length).toBeCloseTo(
    -0.21375,
    10,
  );
  expect(held(original.cuts.link, other.cuts.link)).toBe(false);
  expect(replay(section, other.parts, lengths(original)).error).toBeGreaterThan(
    0.2,
  );
});
it("makes a nominal level outlet an explicit failure", () => {
  const zero = layout(section, {
    ...base,
    pitch: { ...matching, washer: 0, trap: 0 },
  });
  expect(review(zero)).toContain("Insufficient fall");
  const tilted = layout(section, { ...base, pitch: { ...matching, trap: 0 } });
  expect(review(tilted)[0]).toMatch(/pitches differ/);
  expect(replay(section, tilted.parts, lengths(tilted)).error).toBeGreaterThan(
    0.74,
  );
});
it("replays a matrix of rigid dimensions, baselines and outlet grades", () => {
  for (const source of ["print", "revit"] as const)
    for (const grade of [0.25, 0.375, 0.5])
      for (const x of [32, 34, 36, 38]) {
        const p = {
          source,
          pitch: { trap: grade, washer: grade, vanity: 0.375, inlet: 0.375 },
        };
        const s = { ...section, stackX: x };
        const c = layout(s, p);
        expect(review(c)).toEqual([]);
        expect(replay(s, p, lengths(c)).error).toBeLessThan(1e-10);
      }
});
it("rejects a link shorter than both socket insertions", () => {
  const clash = layout({ ...section, vanityY: 11 }, base);
  expect(review(clash)).toContain("No room between fitting lips");
});
