import { expect, it } from "vitest";
import { threeFamilies, useThreeFamily } from "../src/reach/three-families";
import { fresh } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import example from "../examples/three-families.json";
import parallel from "../examples/three-parallel.json";

const s = fresh();
s.pose = { ...s.pose, trap: 0, lead: 1, tail: 2 };
const t = targetFrom(example.commands[1].target!);
const limits = {
  inlet: { max: 9.55 },
  connector: { max: 7.55 },
  outlet: { max: 9.8 },
};
it("compares both families by independent point, axis and fall", () => {
  const report = threeFamilies(s, t);
  expect(report.groups.map((g) => g.intervals.length)).toEqual([1, 2]);
  for (const g of report.groups)
    for (const { witness: w } of g.intervals) {
      const p = w.pose,
        v = replay(p),
        h = (p.trap! * Math.PI) / 180;
      v[0] += (p.lead! - 1) * Math.cos(h);
      v[1] += (p.lead! - 1) * Math.sin(h);
      for (let i = 0; i < 3; i++) v[i] += p.tail! * v[i + 3];
      v.forEach((x, i) =>
        expect(x).toBeCloseTo(example.commands[1].target![i], 8),
      );
      const fall =
        Math.cos((p.roll * Math.PI) / 180) *
        Math.sin((p.angle * Math.PI) / 180);
      expect(w.connectorGrade).toBeCloseTo(
        (12 * fall) / Math.sqrt(1 - fall * fall),
        8,
      );
      expect(w.exitGrade).toBeCloseTo((-12 * v[5]) / Math.hypot(v[3], v[4]), 8);
    }
  expect(s.pose.angle).toBe(45);
  expect(
    threeFamilies(s, t, limits).groups.map((g) => g.intervals.length),
  ).toEqual([1, 0]);
  expect(() =>
    useThreeFamily(s, t, 45, 32, undefined, undefined, limits),
  ).toThrow();
});
it("keeps an installed trap while changing the bend pair and honors a new pin", () => {
  const a = structuredClone(s);
  a.locks.trap = "installed";
  a.pose.trap = 30;
  expect(threeFamilies(a, t).groups.map((g) => g.intervals.length)).toEqual([
    1, 1,
  ]);
  const b = useThreeFamily(a, t, 22.5, 30, "first");
  expect(b.pose.angle).toBe(22.5);
  expect(b.locks.trap).toBe("installed");
  expect(threeFamilies(b, t).groups[1].blockedBy).toBe("first");
  expect(() => useThreeFamily(b, t, 45, 30)).toThrow("fixed first");
  b.locks.first = "free";
  b.locks.tail = "installed";
  expect(threeFamilies(b, t).groups[1].blockedBy).toBe("tail");
  expect(() => useThreeFamily(b, t, 45, 30)).toThrow();
});
it("preserves the slide and rejects unverified stations", () => {
  const f = targetFrom(parallel.commands[1].target!);
  const q = threeFamilies(s, f).groups[1].trades[0];
  if (!("span" in q)) throw Error("lost trade");
  expect(q.span.midpoint.exitGrade).toBe(0);
  expect(() => useThreeFamily(s, f, 45, 23.456)).toThrow();
  expect(useThreeFamily(s, f, 45, 23.456, undefined, 8).pose.lead).toBeCloseTo(
    6.5,
    8,
  );
});
