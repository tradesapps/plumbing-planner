import { expect, it } from "vitest";
import { assemblyCheck } from "../src/reach/assembly-check";
import { driftExtremes } from "../src/reach/trap-drift";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { setting } from "../src/reach/setting";
import { replay } from "./reach/reference";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
function job(trap = 0, angle: 22.5 | 45 = 45) {
  const x = fresh();
  x.pose = {
    ...x.pose,
    angle,
    trap,
    lead: 1,
    gap: 2.75,
    roll: 23.456,
    turn: -75,
  };
  return remember(x, targetAt(x.pose));
}
it("checks both cuts and returns a real failed heading, roll pair and length", () => {
  const s = job(),
    goal = replay(s.pose);
  expect(assemblyCheck(s, r, "new", 0).status).toBe("covered");
  expect(assemblyCheck(s, r, "new", 0.005).status).toBe("covered");
  const result = assemblyCheck(s, r, "new", 0.05);
  expect(result.status).toBe("miss");
  for (const x of result.checks) {
    const y = x.failure!;
    if (!("distance" in y)) throw Error("Expected outlet miss");
    const end = replay({
      ...s.pose,
      trap: y.trap!,
      roll: y.roll,
      turn: y.turn,
      gap: x.cut - 1.5,
    });
    expect(
      Math.hypot(...end.slice(0, 3).map((n, i) => n - goal[i])),
    ).toBeCloseTo(y.distance, 10);
    expect(y.distance).toBeGreaterThan(0.072);
  }
});
it("bounds independent pose samples through the seam for both pairs", () => {
  for (const a of [22.5, 45] as const) {
    const s = job(179.98, a),
      goal = replay(s.pose);
    const result = assemblyCheck(
      s,
      { ...r, limits: { position: 0.15, direction: 2 } },
      "existing",
      0.1,
    );
    expect(result.status).toBe("covered");
    expect(result.checks.length).toBe(1);
    const upper = result.checks[0].upper!;
    for (const yaw of [-0.1, -0.03, 0, 0.021, 0.1])
      for (const roll of [-0.4, -0.21, 0, 0.4])
        for (const turn of [-0.5, 0, 0.2, 0.5]) {
          const actual = replay({
            ...s.pose,
            trap: 179.98 + yaw,
            roll: s.pose.roll + roll,
            turn: s.pose.turn + turn,
          });
          const dist = (j: number) =>
            Math.hypot(...[j, j + 1, j + 2].map((i) => actual[i] - goal[i]));
          expect(dist(0)).toBeLessThanOrEqual(upper.distance);
          expect((360 * Math.asin(dist(3) / 2)) / Math.PI).toBeLessThanOrEqual(
            upper.degrees,
          );
        }
  }
});
it("includes different interior antipodes and reports unresolved on cutoff", () => {
  const s = job(),
    t = targetAt(s.pose);
  t.point.copy(targetAt({ ...s.pose, trap: -160 }).point);
  t.axis.copy(targetAt({ ...s.pose, trap: 150 }).axis);
  const peaks = driftExtremes(s.pose, t, 40);
  expect(peaks.point.trap).toBeCloseTo(20);
  expect(peaks.axis.trap).toBeCloseTo(-30);
  expect(setting(s, targetAt(s.pose), 1, 3, 0.4, 0.5, 0, 0.1).status).toBe(
    "unresolved",
  );
});
it("freezes held degrees of freedom, rejects recutting held pipe and requires a real trap", () => {
  const s = job();
  s.locks.trap = "installed";
  const x = assemblyCheck(s, r, "new", 100);
  expect([x.status, x.trap, x.first, x.second]).toEqual([
    "covered",
    0,
    0.4,
    0.5,
  ]);
  s.locks.first = "pin";
  expect(assemblyCheck(s, r, "existing", 80).first).toBe(0);
  s.locks.pipe = "pin";
  expect(() => assemblyCheck(s, r, "new", 1)).toThrow();
  expect(() => assemblyCheck(fresh(), r, "existing", 0)).toThrow();
  expect(() => assemblyCheck(s, r, "existing", 181)).toThrow();
});
