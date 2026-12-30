import { it, expect } from "vitest";
import { orderBlock } from "../../src/pass/order-block";
import { branchStudy } from "../../src/pass/fixed-b";
const s = branchStudy();
it("accounts for both street orientations and the socket at every joint", () => {
  const p = orderBlock(s, false);
  expect(p.choices.map((c) => c.name)).toEqual([
    "321",
    "323",
    "323 reversed",
    "324",
    "326",
    "326 reversed",
  ]);
  expect(p.choices.filter((c) => !c.blocked).map((c) => c.name)).toEqual([
    "323",
  ]);
  expect(p.choices[4].shortfall).toBeCloseTo(0.00646844335, 8);
  expect(p.choices[1].setback).toBeCloseTo(1.88);
  expect(p.choices[2].setback).toBeCloseTo(2.504);
  expect(p.step).toBeCloseTo(2.38);
  expect(p.spacing).toBe(1.75);
});
it("cannot reach a second bend angle or fit the first two legs of a longer chain", () => {
  const p = orderBlock(s, false);
  expect(p.status).toBe("excluded");
  expect(p.wrongHand).toBe(true);
  expect(p.depth).toBeGreaterThan(2.25);
  expect(p.dot).toBeGreaterThan(Math.cos(Math.PI / 8));
  expect(p.required - p.space).toBeGreaterThan(0.097);
  expect(p.twoBlocked && p.manyBlocked).toBe(true);
});
it("keeps the known positive at the same center with a different socket direction", () => {
  const p = orderBlock(s, true);
  expect(p.tail).toBe("unfinished");
  expect(p.status).toBe("found");
  expect(p.stop.distanceTo(orderBlock(s, false).stop)).toBeCloseTo(
    0.005989624,
    7,
  );
});
it("covers any pitch through the bore with a thinner corner using seated chords", () => {
  const p = orderBlock(s, false, 1.1875, true);
  expect(p.maxGrade).toBeCloseTo(1.8, 10);
  expect(p.checked).toBeGreaterThan(2);
  expect(p.required).toBeLessThan(p.space);
  expect(p.chordX - p.space).toBeGreaterThan(0.143);
  expect(p.status).toBe("excluded");
  expect(orderBlock(s, true, 1.1875, true).status).toBe("found");
});
it("distinguishes a missing crossing proof and a missing order proof", () => {
  const small = orderBlock(s, false, 1.15625, true),
    tiny = orderBlock(s, false, 1.125, true);
  expect(small.tail).toBe("unfinished");
  expect(small.manyBlocked).toBe(true);
  expect(tiny.manyBlocked).toBe(false);
  expect(small.status).toBe("unfinished");
  expect(tiny.status).toBe("unfinished");
  for (const radius of [1.0625, 1.26, NaN])
    expect(() => orderBlock(s, false, radius, true)).toThrow();
});
