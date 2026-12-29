import { expect, it } from "vitest";
import { fresh } from "../src/reach/session";
import { setting } from "../src/reach/setting";
import { replay } from "./reach/reference";
import { targetFrom } from "../src/reach/solve";
function trial(
  angle: 45 | 22.5 = 45,
  roll = -19,
  turn = 30,
  dx = -0.49,
  dy = 0.51,
) {
  const s = fresh();
  const tail = 3.923924923367718;
  s.pose = { angle, roll, turn, trap: 65, lead: 1, gap: 3.5, tail };
  function end(x: number, y: number) {
    const e = replay({ ...s.pose, roll: x, turn: y });
    return e.map((v, j) => (j < 3 ? v + tail * e[j + 3] : v));
  }
  const g = end(roll + dx, turn + dy);
  const t = targetFrom(g);
  function miss(x: number, y: number) {
    const d = end(x, y).map((v, i) => v - g[i]);
    return [
      Math.hypot(...d.slice(0, 3)),
      (360 / Math.PI) * Math.asin(Math.min(1, Math.hypot(...d.slice(3)) / 2)),
    ];
  }
  return { s, t, miss };
}
for (const angle of [45, 22.5] as const)
  it(
    "bounds the dense independent replay including original miss " + angle,
    () => {
      const { s, t, miss } = trial(angle, 179.96, -179.98, -.10, .15);
      const saved = structuredClone(s);
      const r = setting(s, t, 0.1, 1, 0.12, 0.18);
      expect(r.status).toBe("covered");
      for (let i = -16; i <= 16; i++)
        for (let j = -16; j <= 16; j++) {
          const [d, a] = miss(
            s.pose.roll + (i * 0.12) / 16,
            s.pose.turn + (j * 0.18) / 16,
          );
          expect(d).toBeLessThanOrEqual(r.upper!.distance);
          expect(a).toBeLessThanOrEqual(r.upper!.degrees);
        }
      expect(s).toEqual(saved);
    },
  );
it("detects a joint error that either roll tolerates alone", () => {
  const { s, t, miss } = trial(45, 0, 0, 0, 0);
  expect(setting(s, t, 1 / 16, 1, 0.42, 0).status).toBe("covered");
  expect(setting(s, t, 1 / 16, 1, 0, 0.42).status).toBe("covered");
  const r = setting(s, t, 1 / 16, 1, 0.42, 0.42);
  expect(r.status).toBe("miss");
  const [d] = miss(r.failure!.roll, r.failure!.turn);
  expect(d).toBeGreaterThan(1 / 16);
  expect(d).toBeCloseTo(r.failure!.distance, 9);
});
it("retains uncertainty when corners pass, then finds an interior miss", () => {
  const { s, t, miss } = trial(45, 0, 0, 120, 0);
  expect(miss(0, 0)[0]).toBeLessThan(10);
  for (const x of [-180, 180]) expect(miss(x, 0)[0]).toBeLessThan(10);
  expect(setting(s, t, 10, 180, 180, 0, 1).status).toBe("unresolved");
  const r = setting(s, t, 10, 180, 180, 0);
  expect(miss(r.failure!.roll, 0)[0]).toBeGreaterThan(10);
  expect(r.status).toBe("miss");
});
it("handles budget stops and downstream locks without moving the prefix", () => {
  const { s, t } = trial();
  expect(setting(s, t, 1 / 16, 1, 0.1, 0.1, 0).unresolvedFraction).toBe(1);
  s.locks.pipe = "installed";
  expect(setting(s, t, 1 / 16, 1, 180, 0)).toMatchObject({
    status: "covered",
    first: 0,
  });
  s.locks.tail = "pin";
  expect(setting(s, t, 1 / 16, 1, 180, 180).second).toBe(0);
  expect(() => setting(s, t, 0.1, 1, -1)).toThrow();
  expect(() => setting(s, t, 0.1, 1, 0.1, 1, 9000)).toThrow();
});
