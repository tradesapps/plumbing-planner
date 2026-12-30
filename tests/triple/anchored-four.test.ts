import { it, expect } from "vitest";
import { anchoredFour } from "../../src/triple/anchored-four";
import { heightRange } from "../../src/triple/height-range";
import { sources, corners, outletBox } from "../../src/triple/outlet-box";
import { windowBound } from "../../src/triple/window-bound";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
const trial = (id: string) =>
  ([...a, ...b] as Challenge[]).find((q) => q.id === id)!;
it.each(["A14", "A35", "B25", "B36"])(
  "keeps the cut and middle X over both references for %s",
  (id) => {
    const q = trial(id),
      p = heightRange(q).p!,
      first = outletBox(q, p, true);
    expect(first.status).toBe("open");
    if (id === "A14") expect(windowBound(q)!.deck.excluded).toBe(true);
    const { box } = anchoredFour(q, first.fixed);
    expect(box?.status).toBe("pinned");
    for (const ref of sources) {
      const base = box!.at([0, 0, 0], ref);
      for (const d of corners) {
        const v = box!.at(d, ref);
        expect(v.check.centers[1].x).toBeCloseTo(
          (q.gate!.left + q.gate!.right) / 2,
          10,
        );
        expect(v.build.cuts[0]).toBe(first.fixed);
        expect(v.build.cuts[1]).toBe(base.build.cuts[1]);
        expect(v.build.rolls).toEqual(base.build.rolls);
        expect(v.check.screened).toBe(true);
      }
    }
  },
);
it("keeps A17 unresolved until explicitly requesting a fresh cut", () => {
  const q = trial("A17"),
    prev = outletBox(q, heightRange(q).p!, true);
  expect(anchoredFour(q, prev.fixed).box).toBeNull();
  expect(anchoredFour(q).box?.fixed).toBeCloseTo(5.442644, 6);
});
it("requires the actual window and a supported pin", () => {
  expect(() => anchoredFour(trial("A01"))).toThrow();
  expect(() => anchoredFour(trial("A14"), NaN)).toThrow();
});
