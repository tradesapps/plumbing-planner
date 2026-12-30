import { expect, it } from "vitest";
import { tandem, solveTandem, port } from "../../src/pass/tandem";
import { combine } from "../../src/pass/combine";
import { dropB, wallPacket, dropWall } from "../../src/pass/drop-b";
const q = tandem({ a: 128, b: 100 });
const joined = combine({ a: 120, b: 134 }, "b").proposal!;
it("rejects a single direction change and retains the hub-only lower bound", () => {
  const d = dropB(q, undefined, false, "print");
  expect(d.squareMiss).toBeCloseTo(1.19348942, 7);
  expect(d.sideMiss).toBe(0.25);
  expect(d.limits.hubs.excluded).toBe(true);
  expect(d.limits.street.possible.length).toBeGreaterThan(0);
  expect(d.wallGap).toBe(0.4375);
  expect(d.studGap).toBe(1.5625);
  expect(d.check.deckGap).toBeCloseTo(0.08868440329, 10);
  expect(d.pass).toBe(true);
});
it("solves the offset by rolling and seating a third spigot without moving either stop", () => {
  const original = dropB(q, undefined, false, "table");
  expect(original.check.deckGap).toBeCloseTo(-0.00050458337, 10);
  expect(original.pass).toBe(false);
  expect(original.limits.street.possible).toHaveLength(1);
  const straight = dropB(q, undefined, false, "table", 0);
  expect(straight.check.deckGap).toBeGreaterThan(0);
  expect(straight.check.pairs.separate).toBe(false);
  expect(straight.pass).toBe(false);
  const turned = dropB(q, undefined, false, "table", -2);
  expect(turned.check.deckGap).toBeCloseTo(0.00188870908, 10);
  expect(turned.check.pairs.margin).toBeCloseTo(0.080064347, 8);
  expect(turned.pass).toBe(true);
  expect(turned.starts[0]).toEqual(dropWall);
  expect(turned.feedCut.b).toEqual(original.feedCut.b);
  expect(turned.plan.cuts[5]).toBeNull();
  expect(turned.plan.rolls[1]).toBeCloseTo(-2, 10);
  expect(dropB(q, undefined, false, "table", -5).pass).toBe(false);
  expect(() => wallPacket(q, undefined, false, "table")).toThrow();
});
it("pins both ends of the feed using a seated 100, with no fictitious cut at the datum when free", () => {
  const moved = solveTandem({ a: 120, b: 115 }, "b");
  const fixed = wallPacket(moved.result!, undefined, true, "table", -2);
  if (!("shared" in fixed)) throw Error();
  expect(fixed.shared.b.feed).toEqual(moved.initial.B.pipes.feed);
  const sleeve = fixed.wallB.coupling!;
  expect(sleeve.before.distanceTo(port)).toBeCloseTo(0.125, 10);
  expect(sleeve.start.distanceTo(sleeve.end)).toBeCloseTo(1.8125, 10);
  expect(fixed.wallB.tail!.b).toEqual(sleeve.before);
  const single = wallPacket(moved.result!, undefined, false, "table", -2);
  if (!("shared" in single)) throw Error();
  expect(single.shared.b.feed.length).toBeCloseTo(
    fixed.shared.b.feed.length + fixed.wallB.tail!.length + 0.125,
    10,
  );
  expect(single.wallB.tail).toBeNull();
  expect(single.wallB.coupling).toBeNull();
});
it("saves real cuts through the 600 and rejects incompatible pins", () => {
  const packet = wallPacket(joined.layout, joined, false, "print");
  if (!("combined" in packet)) throw Error();
  expect(packet.combined.b.feed.a.z).toBeLessThan(port.z);
  expect(packet.combined.b.feed.b).toEqual(joined.feed.b);
  expect(packet.combined.b.link).toEqual(joined.link);
  expect(() => wallPacket(joined.layout, joined, true, "print")).toThrow();
  expect(() => wallPacket(q, joined, false, "print")).toThrow();
  expect(() => wallPacket(joined.layout, undefined, false, "print")).toThrow();
});
it("keeps hardware and endpoints independent of the lower joint stations", () => {
  for (const a of [111, 125, 141])
    for (const b of [90, 107, 139]) {
      const s = tandem({ a, b });
      for (const held of [false, true]) {
        const d = dropB(s, undefined, held, "table", -2);
        if (held) expect(d.feedCut).toBe(s.B.pipes.feed);
        expect(d.pass).toBe(true);
        expect(d.residual).toBeLessThan(1e-9);
        expect(d.check.grade).toBe(true);
        expect(d.check.cutMargin).toBeGreaterThan(0);
        expect(d.check.deckGap).toBeCloseTo(0.00188870908, 10);
      }
    }
});
