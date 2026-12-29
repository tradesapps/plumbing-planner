import { it, expect } from "vitest";
import { settingRoom, roomAround } from "../src/reach/setting-room";
import { sharedWalk, limits } from "../src/reach/shared-walk";
import { replay } from "./reach/reference";
import { fresh } from "../src/reach/session";

it("isolates the active run across the seam", () => {
  const spans: [number, number][] = [
    [-180, -174],
    [-90, 65],
    [173, 180],
  ];
  expect(roomAround(179, spans, false)).toEqual({ clockwise: 7, counter: 6 });
  expect(roomAround(-179, spans, true)).toEqual({ clockwise: 8, counter: 5 });
  expect(roomAround(140, spans, false)).toBeNull();
  expect(roomAround(41, [[-180, 180]], true)).toEqual({
    clockwise: 180,
    counter: 180,
  });
});
it.each([22.5, 45] as const)(
  "replays shifted targets in both directions at %s",
  (angle) => {
    for (const trap of [null, 10]) {
      const s = fresh();
      const pose = {
        ...s.pose,
        angle,
        turn: 179.99,
        roll: 0,
        trap,
        lead: trap === null ? null : 1,
        gap: 2,
        tail: 3,
      };
      const outlet = (turn: number, gap: number, tail: number) => {
        const v = replay({ ...pose, turn, gap });
        return v.slice(0, 3).map((x, i) => x + tail * v[i + 3]);
      };
      const point = outlet(180.13, 2, 3);
      const r = {
        minConnector: 1.5,
        maxConnector: 11,
        minCut: 1,
        maxCut: 8,
        tolerance: 0.045,
      };
      const errors = { connector: 0.01, outlet: 0.01, turn: 0.2 };
      const room = settingRoom({ ...s, pose }, point, r, errors)!;
      expect(room.clockwise > room.counter).toBe(trap === null);
      for (const downstream of [1, -1]) {
        const sign = downstream * (trap === null ? 1 : -1);
        const width = downstream === 1 ? room.clockwise : room.counter;
        const worst = (d: number) =>
          Math.max(
            ...[-0.01, 0.01].flatMap((a) =>
              [-0.01, 0.01].flatMap((b) =>
                [-0.2, 0.2].map((t) =>
                  Math.hypot(
                    ...outlet(pose.turn + sign * d + t, 2 + a, 3 + b).map(
                      (x, i) => x - point[i],
                    ),
                  ),
                ),
              ),
            ),
          );
        expect(worst(width)).toBeCloseTo(r.tolerance, 8);
        expect(worst(width + 0.0001)).toBeGreaterThan(r.tolerance);
        expect(worst(width - 0.0001)).toBeLessThan(r.tolerance);
      }
    }
  },
);
it("preserves a near-zero setting interval at a tape boundary", () => {
  const { final, ends } = sharedWalk(false, 2, "move", 30, 128);
  const { axis, point } = ends[1];
  expect(
    settingRoom(final!, point, { ...limits, axis }, limits.errors)!.clockwise,
  ).toBeLessThan(1e-8);
});
