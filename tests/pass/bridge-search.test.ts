import { expect, it } from "vitest";
import { unit } from "../../src/bay/bounds";
import {
  reverse,
  reverseExample,
  reverseInput,
  nearTurn,
} from "../../src/pass/reverse";
import { initial } from "../../src/pass/plumb";
import { exampleWall } from "../../src/pass/vent";
import { margins, discoverRoll, armBounds } from "../../src/pass/roll-screen";
import { searchBridge } from "../../src/pass/bridge-search";
const r = reverseExample();
const low = reverseInput(r, exampleWall);
const site = (side: -1 | 1 = 1, spacing = 15) =>
  reverse(
    r,
    { ...initial, pitch: 0.25, side },
    { ...low, bay: { ...low.bay, studs: [-4.75 - spacing, -4.75, 8] } },
    nearTurn,
  );
it("finds a new cut when no angle works on the original connector", () => {
  const h = site();
  const keep = JSON.stringify(h);
  expect(discoverRoll(h, "angled", 6, 4096, 1 / 16).excluded).toBe(true);
  const q = searchBridge(h, "angled", 6, 1 / 16);
  expect(q.status).toBe("found");
  const t = q.hit!;
  expect(t.lengths[3]).toBe(1.625);
  expect(t.h.choice.roll).toBe(40.625);
  expect(t.h.settings).toEqual(h.settings);
  expect(t.h.choice.tail).toEqual(h.choice.tail);
  expect(t.fails).toEqual([]);
  expect(margins(t).min).toBeGreaterThanOrEqual(1 / 16);
  expect(t.h.bore.distanceTo(h.bore)).toBeGreaterThan(0.01);
  expect(JSON.stringify(h)).toBe(keep);
});
it("does not confuse a stopped search, a downstream conflict and an exclusion", () => {
  const h = site(-1);
  const budget = searchBridge(h, "angled", 6, 1 / 16, 4);
  expect(budget.status).toBe("budget");
  expect(budget.left).toBeGreaterThan(0);
  expect(budget.hit).toBeNull();
  const q = searchBridge(h, "angled", 6, 1 / 16);
  expect(q.status).toBe("excluded");
  expect(q.left + q.open).toBe(0);
  expect(
    q.blocked.reduce(
      (sum, b) => sum + (b.u.hi - b.u.lo) * (b.span.hi - b.span.lo),
      0n,
    ),
  ).toBe(4n * unit * unit);
  const short = searchBridge(site(), "angled", 0, 1 / 16, 240);
  expect(short.status).not.toBe("excluded");
  expect(short.hit).toBeNull();
});
it("checks actual unrounded angles between shop marks", () => {
  const q = searchBridge(site(1, 14.8), "angled", 6, 1 / 16);
  expect(q.hit?.fails).toEqual([]);
  expect(q.hit!.h.choice.roll * 8).not.toBeCloseTo(
    Math.round(q.hit!.h.choice.roll * 8),
    6,
  );
});
it("bounds the entire varying span including both ends of each box", () => {
  const h = site(-1);
  for (const cell of searchBridge(h, "angled", 6, 1 / 16).blocked) {
    const ranges = armBounds(h, "angled", cell.span)(cell.u);
    for (const n of [cell.span.lo, cell.span.hi]) {
      for (const d of [cell.u.lo, cell.u.hi]) {
        const roll = (180 * Math.atan(Number(d) / Number(unit))) / Math.PI;
        const t = reverse(h.r, h.settings, h.low, {
          ...nearTurn,
          span: Number(n) / Number(unit),
          roll,
        });
        const lip = t.lip * Number(unit);
        expect(lip).toBeGreaterThanOrEqual(Number(ranges.lip.lo) - 0.1);
        expect(lip).toBeLessThanOrEqual(Number(ranges.lip.hi) + 0.1);
      }
    }
  }
});
