import { it, expect } from "vitest";
import { surveyBands } from "../../src/triple/survey-band";
import { heightRange, measure } from "../../src/triple/height-range";
import { bandCorners, type Reference } from "../../src/triple/outlet-box";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
it.each([
  ["A17", "print", 1],
  ["A17", "family", 0],
  ["B26", "family", 2],
  ["B26", "print", 4],
] as [string, Reference, number][])(
  "keeps the original drop on %s when using %s",
  (key, source, count) => {
    const q = ([...a, ...b] as Challenge[]).find((q) => q.id === key)!;
    const held = measure(q, heightRange(q).p!, 0, "family").build.cuts[0];
    const result = surveyBands(q, held, source);
    expect(result.filter((x) => x.box)).toHaveLength(count);
    for (const [i, r] of result.entries()) {
      expect(r.band.low).toBe((i - 2) / 32);
      expect(r.band.high).toBe((i - 1) / 32);
      if (!r.box) continue;
      const box = r.box;
      for (const d of bandCorners(r.band)) {
        const v = box.at(d, source);
        expect(v.ok).toBe(true);
        expect(v.build.cuts[0]).toBe(held);
      }
      const mid = (r.band.low + r.band.high) / 2;
      expect(box.at([0, mid, 0], source).ok).toBe(true);
      expect(() =>
        box.at([0, mid, 0], source === "family" ? "print" : "family"),
      ).toThrow();
      expect(() =>
        box.at([0, mid > 0 ? -1 / 16 : 1 / 16, 0], source),
      ).toThrow();
    }
  },
);
it("rejects a zero-width band", () =>
  expect(() => bandCorners({ source: "family", low: 0, high: 0 })).toThrow());
