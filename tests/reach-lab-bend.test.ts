import { it, expect } from "vitest";
import data from "../examples/lab-bend.json";
import { labBend, advanceBend } from "../src/reach/lab-bend";
import { finishCut } from "../src/reach/finish";
import { read, apply, restore } from "../src/reach/session";
import { replay } from "./reach/reference";
const raw = JSON.stringify(data.start),
  s = read(raw),
  request = data.commands[0];
function job(angle: 22.5 | 45, turn: number, tail: number, remembered: number) {
  const p = { ...s.pose, angle, tail };
  const v = replay({ ...p, turn });
  return JSON.stringify({
    ...s,
    pose: p,
    outlet: [
      ...v.slice(0, 3).map((n, j) => n + remembered * v[j + 3]),
      ...v.slice(3),
    ],
  });
}
it("keeps a loose off-grid pipe even when neither tape strategy works", () => {
  const r = labBend(raw, request);
  expect(r.selected).toBe("reuse");
  expect(r.plan!.turn).toBeCloseTo(60.195, 9);
  expect(r.keepsCurrent).toBe(false);
  expect(r.choices.single).toBeNull();
  expect(r.choices.either).toBeNull();
  expect(r.steps.commands).toEqual([]);
  expect(r.accepted).toEqual(s);
  const pin = advanceBend(r, raw, request, "pin");
  expect(pin.accepted.pose.tail).toBeNull();
  expect(pin.accepted.locks).toEqual({ ...s.locks, last: "pin" });
  for (const stage of ["A", "B"] as const) {
    const q = advanceBend(pin, raw, request, stage);
    const [a, b, c] = q.steps.commands;
    if (a.type !== "place" || b.type !== "lock" || c.type !== "finishCut")
      throw Error("unexpected replay");
    expect(apply(apply(s, a), b)).toEqual(pin.accepted);
    expect(finishCut(pin.accepted, c).next).toEqual(q.accepted);
    expect(q.accepted.pose.tail).toBe(s.pose.tail);
    expect(q.accepted.outlet).toEqual(s.outlet);
    expect(restore(s, JSON.stringify(q.accepted))).toEqual(q.accepted);
    expect(() => finishCut(pin.accepted, { ...c, exposure: 6.27 })).toThrow();
  }
});
it.each([45, 22.5] as const)(
  "holds even an unpinned connector by the last lock at %s",
  (angle) => {
    const input = JSON.parse(job(angle, 60.05, 0.11, 0.11));
    input.locks.pipe = "free";
    const tmp = JSON.stringify(input);
    const r = labBend(tmp, { ...request, stage: "A" });
    expect(0.11 + 0.75 - 0.75).not.toBe(0.11);
    expect(r.keepsCurrent).toBe(true);
    expect(r.accepted.pose.tail).toBe(0.11);
    expect(r.accepted.locks.pipe).toBe("free");
    expect(() =>
      apply(r.accepted, { type: "place", change: { gap: 2 } }),
    ).toThrow();
    for (const [i, p] of r.plan!.plans.entries()) {
      const v = replay(p.next.pose);
      const miss = Math.hypot(
        ...r.ends[i].point.map((x, j) => x - v[j] - 0.11 * v[j + 3]),
      );
      expect(miss).toBeLessThan(request.limits.tolerance);
    }
  },
);
it("separates a replacement from distinct later cuts and a blocked bend", () => {
  const a = labBend(job(22.5, 60.01, 6.25, 6.75), request);
  expect(a.selected).toBe("either");
  expect(a.plan!.plans.map((p) => p.cut)).toEqual([7, 7.5]);
  const b = labBend(job(22.5, 60.1, 6.233, 6.267), {
    limits: { ...request.limits, tolerance: 0.045 },
    denominator: 16,
  });
  expect(b.selected).toBe("single");
  expect(b.plan!.plans.map((p) => p.cut)).toEqual([7, 7]);
  const c = job(22.5, 130, 6.25, 6.75);
  expect(labBend(c, request).plan).toBeNull();
  expect(() => labBend(c, { ...request, stage: "pin" })).toThrow();
});
it("refuses a changed source, different constraints, held finish or skipped pin", () => {
  const r = labBend(raw, request);
  expect(() => advanceBend(r, null, request, "pin")).toThrow(/changed/);
  expect(() => advanceBend(r, raw, request, "B")).toThrow(/before/);
  expect(() =>
    advanceBend(
      r,
      raw,
      { ...request, limits: { ...request.limits, degrees: 2 } },
      "pin",
    ),
  ).toThrow(/changed/);
  expect(() =>
    labBend(
      JSON.stringify({ ...s, locks: { ...s.locks, tail: "installed" } }),
      request,
    ),
  ).toThrow(/loose/);
});
