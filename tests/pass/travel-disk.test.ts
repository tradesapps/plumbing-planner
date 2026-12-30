import { it, expect } from "vitest";
import { excludeFiveDisk } from "../../src/pass/travel-disk";
import { dropB, wallPacket } from "../../src/pass/drop-b";
import { diskChoice } from "../../src/pass/disk-plot";
import { tandem } from "../../src/pass/tandem";
const site = tandem({ a: 128, b: 100 });
const get = (name: string) =>
  dropB(site, undefined, true, "table", diskChoice(name));
it("covers the smaller disk including both signs without promoting an unfinished test", () => {
  const closed = excludeFiveDisk(4500);
  expect(closed.strips.length).toBe(8);
  expect(closed.excluded).toBe(true);
  for (const [i, s] of closed.strips.entries()) {
    expect(s.from).toBeLessThanOrEqual((i * 4500) / 8);
    expect(s.to).toBeGreaterThanOrEqual(((i + 1) * 4500) / 8);
    expect(s.x).toBeGreaterThanOrEqual(s.to * 1e-6);
    expect(s.depth).toBeGreaterThanOrEqual(
      5.379156996358521 + Math.sqrt(4500 ** 2 - s.from ** 2) / 48e6,
    );
  }
  expect(excludeFiveDisk(4700).excluded).toBe(false);
  expect(excludeFiveDisk(4500, 1).excluded).toBe(false);
  expect(() => excludeFiveDisk(-1)).toThrow();
});
it("changes direction of a move with no change in radius or downstream pins", () => {
  const right = get("across"),
    forward = get("forward");
  expect(right.radius).toBe(forward.radius);
  expect(right.check.pairs.separate).toBe(false);
  expect(forward.pass).toBe(true);
  expect(forward.check.deckGap).toBeCloseTo(0.00054301876766, 11);
  expect(forward.check.deckGap - get("center").check.deckGap).toBeCloseTo(
    1 / 32 / 48,
    12,
  );
  expect(forward.feedCut).toBe(site.B.pipes.feed);
  expect(get("both").pass).toBe(false);
  expect(get("both").radius).toBeCloseTo(Math.SQRT2 / 32, 12);
  expect(() =>
    dropB(site, undefined, true, "table", {
      bends: 5,
      shift: 0.09,
      forward: 0.09,
    }),
  ).toThrow();
  expect(() =>
    wallPacket(site, undefined, true, "table", diskChoice("both")),
  ).toThrow();
});
it("a separate five-bend witness brackets the disk result", () => {
  expect(get("inside").pass).toBe(false);
  const d = get("edge");
  expect(d.radius).toBeGreaterThan(0.0045);
  expect(d.radius).toBeLessThan(0.0047);
  expect(d.check.deckGap).toBeCloseTo(6.6394724e-7, 12);
  expect(d.plan.rolls[1]).toBeCloseTo(0.282, 10);
  expect(d.pass).toBe(true);
  expect(d.check.pairs.margin).toBeGreaterThan(0.04);
  expect(d.feedCut).toBe(site.B.pipes.feed);
  expect(d.residual).toBeLessThan(1e-10);
});
