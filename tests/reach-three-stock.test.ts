import { it, expect } from "vitest";
import { fresh } from "../src/reach/session";
import { threeCutsAt, threeCuts, useThreeCuts } from "../src/reach/three-cuts";
import { threeRanges } from "../src/reach/three-ranges";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import sample from "../examples/three-stock.json";
import parallel from "../examples/three-parallel.json";
import tangent from "../examples/three-tangent.json";
const s = fresh();
s.pose = { ...s.pose, trap: 0, lead: 1, tail: 2 };
const { target, limits } = sample.commands[1],
  t = targetFrom(target!);
it("finds capped fits when every sampled heading misses", () => {
  expect(threeCuts(s, t, 1, [], limits).choices).toEqual([]);
  const r = threeRanges(s, t, limits).intervals;
  expect(r).toHaveLength(1);
  expect(r[0].from).toBeCloseTo(23.426937, 5);
  expect(r[0].to).toBeCloseTo(23.502125, 5);
  expect(r[0].includeFrom && r[0].includeTo).toBe(true);
  const x = useThreeCuts(s, t, 23.456, "tail", undefined, limits);
  const bad = { ...limits, connector: { max: 7.3 } };
  const probe = threeCutsAt(x, t, 23.456, undefined, bad);
  if (probe.status !== "stock") throw Error("missed connector");
  expect(probe.failed[0].piece).toBe("connector");
  expect(probe.failed[0].spare).toBeCloseTo(-0.2, 9);
  expect(() => useThreeCuts(x, t, 23.456, undefined, undefined, bad)).toThrow();
  expect(threeRanges(x, t, bad).intervals).toEqual([]);
});
it("isolates the exact measured cuts at an off-grid point", () => {
  for (const [name, length] of [
    ["inlet", 9.5],
    ["connector", 7.5],
    ["outlet", 9.75],
  ] as const) {
    const r = threeRanges(s, t, {
      ...limits,
      [name]: { min: length, max: length },
    });
    expect(r.intervals).toHaveLength(1);
    const [x] = r.intervals;
    expect(x.from).toBeCloseTo(23.456, 7);
    expect(x.from).toBe(x.to);
  }
});
it("clips special trades and holds at the actual cut", () => {
  const p = targetFrom(parallel.commands[1].target!),
    q = targetFrom(tangent.commands[1].target!);
  const caps = { outlet: { max: 11.25 }, inlet: { max: 10 } };
  const r = threeRanges(s, p, caps).trades[0];
  if (!("span" in r)) throw Error("lost slide");
  expect(r.span.min).toBeCloseTo(8, 10);
  expect(r.span.max).toBe(10);
  expect(r.span.minOpen || r.span.maxOpen).toBe(false);
  expect(() => useThreeCuts(s, p, 23.456, "lead", 7.95, caps)).toThrow();
  const x = useThreeCuts(s, p, 23.456, "lead", 8, caps);
  expect(threeRanges(x, p, { outlet: { max: 11.1 } }).trades).toHaveLength(0);
  const single = threeRanges(s, q, { connector: { min: 7.5, max: 7.5 } })
    .trades[0];
  if (!("span" in single)) throw Error("lost point");
  expect(single.span.min).toBeCloseTo(9.5, 8);
  expect(single.span.min).toBe(single.span.max);
  expect(threeRanges(s, p, { connector: { max: 7.4 } }).trades).toEqual([]);
});
it("rejects invalid limits", () => {
  for (const limits of [
    { lead: 8 },
    { connector: { min: 1, max: 0.9 } },
    { outlet: { max: NaN } },
    { inlet: 0 },
    null,
  ] as any[]) {
    expect(() => threeRanges(s, t, limits)).toThrow();
  }
});
for (const angle of [45, 22.5] as const)
  it("retains independently planted capped fits at " + angle, () => {
    for (let k = 0; k < 120; k++) {
      const p = {
        ...s.pose,
        angle,
        roll: k * 2 - 123,
        turn: k + 19,
        trap: k * 2.39 - 164.32,
        lead: 5 + (k % 7),
        tail: 3 + (k % 6),
        gap: 0.1 + (k % 11),
      };
      const a = (p.trap * Math.PI) / 180,
        ind = replay(p);
      ind[0] += (p.lead - 1) * Math.cos(a);
      ind[1] += (p.lead - 1) * Math.sin(a);
      for (let i = 0; i < 3; i++) ind[i] += p.tail * ind[i + 3];
      const job = { ...s, pose: { ...s.pose, angle } },
        t = targetFrom(ind);
      const lim = {
        inlet: { max: p.lead + 1.51 },
        outlet: { max: p.tail + 0.76 },
        connector: { max: p.gap + 1.51 },
      };
      const r = threeRanges(job, t, lim);
      if (!r.intervals.some((x) => x.from <= p.trap && x.to >= p.trap))
        throw Error("lost " + k);
      for (const { witness: w } of r.intervals) {
        if (
          w.leadCut > lim.inlet.max + 1e-8 ||
          w.tailCut > lim.outlet.max + 1e-8 ||
          w.connectorCut > lim.connector.max + 1e-8
        )
          throw Error("over cap");
        const b = (w.pose.trap! * Math.PI) / 180,
          v = replay(w.pose);
        v[0] += (w.pose.lead! - 1) * Math.cos(b);
        v[1] += (w.pose.lead! - 1) * Math.sin(b);
        for (let i = 0; i < 3; i++) v[i] += w.pose.tail! * v[i + 3];
        if (v.some((a, j) => Math.abs(a - ind[j]) > 1e-7))
          throw Error("replay");
      }
    }
  });
