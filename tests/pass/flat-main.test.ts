import { expect, it } from "vitest";
import {
  solveHeldB,
  solveTandem,
  tandem,
  windows,
} from "../../src/pass/tandem";
import { proposeB, proposalPacket } from "../../src/pass/coupled";

const start = { a: 111, b: 132 };
it("only refines an inconclusive result with the stated finite profile", () => {
  expect(solveTandem(start, "b").state).toBe("unresolved");
  expect(solveHeldB(start).result).toBeNull();
  const x = solveHeldB(start, true);
  const t = x.result!;
  expect(t.a).toBeCloseTo(140.9343632715, 9);
  expect(t.main![1].length).toBeCloseTo(3.936301942, 8);
  expect(t.main![2].length).toBeCloseTo(2.186301942, 8);
  expect(t.extent!.gaps.downstreamBarrel).toBeCloseTo(0.795015305, 8);
  expect(t.margin).toBeGreaterThan(0.54);
  expect(t.coarse).toBeLessThan(0);
  expect(t.B.pipes.feed).toEqual(x.initial.B.pipes.feed);
  expect(t.B.pipes.diagonal).toEqual(x.initial.B.pipes.diagonal);
  expect(t.row.fixed.seat).toEqual(x.initial.row.fixed.seat);
});
it("preserves the length exclusion and doesn't assume zero clearance", () => {
  const at = (b: number) => solveHeldB({ ...start, b }, true);
  expect(at(133.25).result?.main).toHaveLength(3);
  expect(at(133.375).state).toBe("unresolved");
  expect(at(134).state).toBe("excluded");
  for (const b of [100, 115, 126, 131, 134]) {
    const p = { ...start, b };
    const u = solveTandem(p, "b"),
      v = at(b);
    expect(v.state).toBe(u.state);
    expect(v.result?.main).toEqual(u.result?.main);
    expect(v.result?.extent).toBeUndefined();
  }
});
it("checks spacing just above and below both limits along the inclined axis", () => {
  const c = 1 / Math.hypot(1, 1 / 48);
  const near = (length: number) =>
    solveHeldB({ a: 111, b: windows.a[1] - length * c }, true);
  expect(near(8 - 1e-6).state).toBe("excluded");
  expect(near(8 + 1e-6).state).toBe("unresolved");
  expect(near(8.25 - 1e-6).state).toBe("unresolved");
  expect(near(8.25 + 1e-6).state).toBe("found");
  expect(tandem({ a: 111, b: 132 }, true).main).toBeNull();
});
it("retains the profile hypothesis on a full export", () => {
  const r = {
    positions: start,
    extra: 1.59375,
    headroom: 0.8125,
    budget: 20,
    loose: true,
  };
  expect(proposeB(r).status).toBe("main");
  const x = proposalPacket({ ...r, flat: true }, 8);
  expect(x.shared.flatBarrels?.required).toBe(0.25);
  expect(x.shared.flatBarrels?.radius).toBe(2.25);
  expect(x.pins.fixedFeed).toEqual(x.shared.b.feed);
  expect(() => proposalPacket(r, 8)).toThrow();
});
