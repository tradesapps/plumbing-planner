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

it("keeps allowance-only alternatives out of passing packets", () => {
  const r = {
    positions: { a: 111, b: 133.375 },
    extra: 1.59375,
    headroom: 0.8125,
    budget: 20,
    loose: true,
    flat: true,
    near: 0,
  };
  const x = proposeB(r);
  if (x.status !== "menu" || !x.near) throw Error(x.status);
  expect(x.near.deficit).toBeCloseTo(0.00269447756862, 10);
  expect(x.main.result).toBeNull();
  expect(x.q.main).toBeNull();
  expect(x.q.A.pipes.downstream.length).toBeCloseTo(1.5, 10);
  expect(x.rows.filter((t) => t.exception)).toHaveLength(5);
  expect(x.solutions).toHaveLength(0);
  expect(x.q.B.pipes.feed).toEqual(x.main.initial.B.pipes.feed);
  expect(x.q.row.fixed.end).toEqual(x.main.initial.row.fixed.end);
  expect(() => proposalPacket(r, 8)).toThrow();
  expect(proposeB({ ...r, near: undefined }).status).toBe("main");
  expect(proposeB({ ...r, flat: false }).status).toBe("main");
});
it("charges the tail directly against the space between lips", () => {
  const r = {
    positions: { a: 111, b: 133.5 },
    extra: 1.59375,
    headroom: 0.8125,
    budget: 20,
    loose: true,
    flat: true,
    near: 0.125,
  };
  const x = proposeB(r);
  if (x.status !== "main" || !x.near) throw Error("Must stop before placement");
  expect(x.near.space).toBeCloseTo(-0.00272160136, 9);
  expect(x.checked).toBe(0);
  const y = proposeB({ ...r, near: 0, budget: 1 });
  if (y.status !== "menu" || !y.near) throw Error(y.status);
  expect(y.complete).toBe(false);
  expect(y.near.space - x.near.space).toBeCloseTo(0.125, 10);
  expect(y.near.deficit).toBeCloseTo(0.12772160136, 9);
});
