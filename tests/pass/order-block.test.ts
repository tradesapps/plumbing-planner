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
