import { it, expect } from "vitest";
import { windowBound } from "../../src/triple/window-bound";
import { heightRange } from "../../src/triple/height-range";
import { dropChoice } from "../../src/triple/drop-choice";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
const rows = [...a, ...b] as Challenge[];
const trial = (id: string) => rows.find((q) => q.id === id)!;
it("does not use sampled rolls or elbow angles", () => {
  const q = trial("A14");
  const w = windowBound(q)!;
  expect(w.deck.excluded).toBe(true);
  expect(w.width).toBe(1 / 32);
  expect(w.deck.needed).toBeCloseTo(0.0391737754, 9);
  expect(w.deck.maxError).toBeLessThan(1 / 16);
  expect(windowBound({ ...q, s: { ...q.s, turns: [45, 45, 45] } })).toEqual(w);
  expect(windowBound({ ...q, gate: null })).toBeNull();
});
it("allows the same window at the opposite offset and leaves equality open", () => {
  const q = trial("A14"),
    w = windowBound(q)!;
  const half = w.deck.needed / 2,
    x = 36 - w.center;
  expect(
    windowBound({ ...q, gate: { left: x - half, right: x + half } })!.deck
      .excluded,
  ).toBe(false);
  expect(
    windowBound({ ...q, gate: { left: x - half + 1e-6, right: x + half } })!
      .deck.excluded,
  ).toBe(true);
});
it.each(["A35", "B26"])(
  "a fourth elbow in %s bypasses the three-elbow bound",
  (id) => {
    const q = trial(id),
      w = windowBound(q)!;
    expect(w.deck.excluded).toBe(false);
    expect(w.profile.excluded).toBe(true);
    const p = heightRange(q).p!;
    expect(p.s.turns).toHaveLength(4);
    expect(dropChoice(q, p).status).toBe("verified");
  },
);
it("separates the deck result from the first corner assumption on all gated controls", () => {
  const widths = rows.flatMap((q) => windowBound(q) ?? []);
  expect(widths).toHaveLength(48);
  expect(widths.filter((w) => w.deck.excluded)).toHaveLength(21);
  expect(widths.filter((w) => w.profile.excluded)).toHaveLength(26);
});
