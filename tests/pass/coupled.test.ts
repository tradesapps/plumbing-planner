import { it, expect } from "vitest";
import { proposeB, proposalPacket } from "../../src/pass/coupled";
const start = {
  positions: { a: 111, b: 115 },
  loose: true,
  extra: 1.59375,
  headroom: 13 / 16,
  budget: 20,
};
it("keeps the feed and vent and recovers both wall and main together", () => {
  const x = proposeB(start);
  if (x.status !== "menu") throw Error(x.status);
  expect(x.complete).toBe(true);
  expect(x.solutions).toHaveLength(5);
  expect(x.solutions[0].d.parts.length).toBe(3);
  expect(x.q.a).toBeGreaterThan(111);
  expect(x.q.b).toBe(115);
  for (const r of x.solutions) {
    expect(r.order).toBe("staged");
    expect(r.turn).toBe("rolled");
    expect(r.d.feedCut).toEqual(x.main.initial.B.pipes.feed);
  }
});
it("distinguishes exhaustion, the unmodified bay and a fixed inlet", () => {
  expect(proposeB({ ...start, extra: 0 }).status).toBe("bay");
  const x = proposeB({ ...start, budget: 1 });
  expect(x.complete).toBe(false);
  expect(x.solutions).toHaveLength(0);
  const y = proposeB({ ...start, loose: false });
  expect(y.solutions?.every((r) => r.d.shift === 0)).toBe(true);
});
it("distinguishes a cut shortage, an inconclusive envelope and a finite-menu miss", () => {
  const byStation = (b: number) =>
    proposeB({ ...start, positions: { a: 111, b } });
  expect(byStation(134).main.state).toBe("excluded");
  expect(byStation(132).main.state).toBe("unresolved");
  expect(byStation(126).solutions?.length).toBe(5);
  expect(byStation(100).q?.a).toBe(111);
  expect(proposeB({ ...start, extra: 1.5 })).toMatchObject({
    status: "menu",
    checked: 20,
    complete: true,
    solutions: [],
  });
});
it("recomputes a complete packet and refuses stale, blocked, and unchecked trials", () => {
  const p = proposalPacket(start, 8);
  expect(p.proposal.feedStart).toEqual(p.pins.fixedFeed.a);
  expect(p.proposal.vent).toEqual(p.crossingB.vent);
  expect(p.crossingB.upper.x).toBe(23.625 - 3 / 64);
  expect(proposalPacket({ ...start, budget: 8 }, 8).proposal.complete).toBe(
    false,
  );
  expect(() => proposalPacket(start, 7)).toThrow();
  expect(() => proposalPacket({ ...start, extra: 0 }, 8)).toThrow();
  expect(() => proposalPacket({ ...start, budget: 4 }, 8)).toThrow();
  expect(() => proposalPacket({ ...start, headroom: 0.6875 }, 8)).toThrow();
});
it("keeps eligibility separate from ranking and recomputes each upper offset", () => {
  const x = proposeB({ ...start, extra: 1.75, headroom: 0.875 });
  if (x.status !== "menu") throw Error(x.status);
  expect(x.solutions.length).toBe(20);
  for (const r of x.rows) {
    expect(r.over.end.x).toBe(r.d.inlet.x);
    expect(r.over.end.z).toBe(r.d.inlet.z);
    expect(r.d.allowanceGap).toBeGreaterThan(0);
  }
  expect(x.solutions[0].d.parts.length).toBe(3);
  expect(proposeB({ ...start, loose: false }).solutions).toHaveLength(3);
});

it("pins the actual top cut while centering B through the same hole", () => {
  const first = proposalPacket(start, 8);
  const p = first.crossingB.pipes[4];
  const top = { installed: false, x: p.a.x, bottom: p.a.y };
  const next = { ...start, top, loose: false };
  const refit = proposalPacket(next, 4);
  expect(refit.pins.fixedTop).toEqual(p);
  expect(refit.pins.fixedFeed).toEqual(first.pins.fixedFeed);
  expect(refit.crossingB.vent).toEqual(first.crossingB.vent);
  expect(refit.crossingB.pipes[0].a.x - p.a.x).toBe(3 / 64);
  expect(refit.crossingB.pipes[1].length).toBeCloseTo(4.97082067813, 9);
  expect(refit.crossingB.pipes[3].length).toBeCloseTo(5.04475262386, 9);
  expect(refit.crossingB.pipes[2].length).toBeCloseTo(10.99902323257, 9);
  expect(proposalPacket({ ...next, extra: 2 }, 2).pins.fixedTop).toEqual(p);
});
it("keeps static closure separate from a rigid stroke between installed pipes", () => {
  const p = proposalPacket(start, 8).crossingB.pipes[4];
  const request = {
    ...start,
    top: { installed: true, x: p.a.x, bottom: p.a.y },
    headroom: 2,
  };
  const x = proposeB(request);
  if (x.status !== "menu") throw Error(x.status);
  expect(x.solutions).toHaveLength(0);
  expect(x.total).toBe(10);
  expect(x.rows.filter((t) => t.closure)).toHaveLength(5);
  for (const row of x.rows) {
    expect(row.seating).toBeNull();
    if (row.over.pass)
      expect(row.closure).toEqual({
        minLift: 27 / 32,
        maxLift: -0.75,
        shortfall: 51 / 32,
      });
  }
  expect(() => proposalPacket(request, 8)).toThrow();
});
