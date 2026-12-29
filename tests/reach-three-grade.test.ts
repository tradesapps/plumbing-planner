import { it, expect } from "vitest";
import { threeCutsAt, threeCuts, useThreeCuts } from "../src/reach/three-cuts";
import { threeRanges } from "../src/reach/three-ranges";
import { threeFamilies, useThreeFamily } from "../src/reach/three-families";
import { fresh } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import example from "../examples/three-grade.json";
import parallel from "../examples/three-parallel.json";
const s = fresh();
s.pose = { ...s.pose, trap: 0, lead: 1, tail: 2 };
const t = targetFrom(example.commands[1].target!);
it("splits at the connector grade equality and rechecks adoption", () => {
  const r = threeRanges(s, t, undefined, 0.25);
  expect(r.intervals).toHaveLength(2);
  const x = r.intervals[1];
  expect(x.from).toBeCloseTo(31.962507217, 7);
  expect(x.includeFrom).toBe(true);
  const p = useThreeCuts(s, t, x.from, "first", undefined, undefined, 0.25);
  const z = Math.sin(Math.PI / 4) * Math.cos((p.pose.roll * Math.PI) / 180);
  expect((12 * z) / Math.sqrt(1 - z * z)).toBeCloseTo(0.25, 8);
  expect(threeCutsAt(p, t, x.from, undefined, undefined, 0.251).status).toBe(
    "connector fall",
  );
  expect(
    threeCuts(s, t, 1, [30, 32], undefined, 0.25).probes.map((x) => x.status),
  ).toEqual(["connector fall", "found"]);
  expect(() =>
    useThreeFamily(s, t, 45, 30, "pipe", undefined, undefined, 0.25),
  ).toThrow("connector fall");
  expect(
    threeFamilies(s, t, undefined, 0.25).groups[1].intervals[1].from,
  ).toBeCloseTo(x.from, 8);
  expect(() => threeRanges(s, t, undefined, -1)).toThrow();
});
it("treats zero as level or falling and vertical travel by sign", () => {
  const p = targetFrom(parallel.commands[1].target!);
  expect(threeRanges(s, p, undefined, 0).trades).toHaveLength(1);
  expect(threeRanges(s, p, undefined, 0.25).fall.blocked).toBe(true);
  expect(threeRanges(s, p, undefined, 0.25).trades).toHaveLength(0);
  for (const roll of [0, 180]) {
    const v = replay({ ...s.pose, roll, turn: 180 });
    for (let j = 0; j < 3; j++) v[j] += 2 * v[j + 3];
    const r = threeRanges(s, targetFrom(v), undefined, 0.25);
    expect(r.fall.outlet).toBe(roll === 0 ? "vertical down" : "vertical up");
    expect(r.trades).toHaveLength(roll === 0 ? 1 : 0);
  }
});
for (const angle of [22.5, 45] as const)
  it(
    "compares capped grade ranges against independent fall at " + angle,
    () => {
      const job = { ...s, pose: { ...s.pose, angle } };
      let checks = 0,
        usable = 0;
      for (let i = 0; i < 48; i++) {
        const p = {
          ...job.pose,
          trap: 23.456 + i,
          turn: ((i * 47) % 179) - 90,
          roll: ((i * 31) % 355) - 175,
          gap: 1 + (i % 10),
        };
        const v = replay(p);
        for (let j = 0; j < 3; j++) v[j] += 2 * v[j + 3];
        const t = targetFrom(v),
          min = [0, 0.25, 1, 3][i % 4];
        const cap = { connector: { max: 12.5 }, inlet: { max: 11 } };
        const r = threeRanges(job, t, cap, min);
        for (let k = 0; k < 720; k++) {
          const h = -179.777 + 0.5 * k,
            x = threeCutsAt(job, t, h, undefined, cap);
          if (x.status !== "found") continue;
          const z =
            Math.cos((x.choice.pose.roll * Math.PI) / 180) *
            Math.sin((angle * Math.PI) / 180);
          const ok =
            12 * z >= min * Math.sqrt(1 - z * z) &&
            -12 * v[5] >= min * Math.hypot(v[3], v[4]);
          const hit = r.intervals.some((a) => a.from <= h && h <= a.to);
          if (ok !== hit) throw Error(JSON.stringify({ p, h, min, ok, r }));
          checks++;
          if (hit) usable++;
        }
      }
      console.log({ angle, checks, usable });
      expect(usable).toBeGreaterThan(0);
    },
    20000,
  );
