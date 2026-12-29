import { it, expect } from "vitest";
import {
  pinPairs,
  shiftOutlet,
  replayWalk,
  pinLimits,
} from "../src/reach/pin-walk";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";
it("blocks the nominal best and replays both decisions while keeping the pin", () => {
  const [a, b] = pinPairs();
  expect(a.miss).toBeLessThan(b.miss);
  expect(a.check.reason).toBe("outside stock");
  expect(b.check.covered).toBe(true);
  const x = replayWalk([1, 8]);
  expect(x.replay.commands.reduce(placeOutlet, x.replay.start)).toEqual(x.s);
  expect(x.s.pose.gap).toBe(3);
  expect(x.s.pose.tail).toBe(5.3125);
  expect(x.s.locks.first).toBe("installed");
  expect(x.s.locks.pipe).toBe("pin");
  for (const invalid of [
    [0],
    [1, 1],
    [1, 127],
    [1, 8, 8],
    [1, 8.1],
    [1, 129],
    [2],
    [-1],
  ])
    expect(() => replayWalk(invalid)).toThrow();
});
it("matches independent error bounds across all 225 target positions with no preview mutation", () => {
  const { s } = replayWalk([1]);
  const old = JSON.stringify(s);
  // Every target is translated along the original exit axis. Its
  // perpendicular projection about the connector keeps the planted peak at 60°.
  // Both worst roll endpoints then occur at 60±0.25° for every positive cut.
  const candidates = [];
  for (let j = 14; j <= 139; j++) {
    const ends = [];
    for (const a of [-0.01, 0.01])
      for (const b of [-0.01, 0.01])
        for (const turn of [59.75, 60.25]) {
          const p = replay({ ...s.pose, turn, gap: 3 + a });
          ends.push(
            p.slice(0, 3).map((x, i) => x + (j / 16 - 0.75 + b) * p[i + 3]),
          );
        }
    candidates.push(ends);
  }
  let count = 0;
  for (let i = -96; i <= 128; i++) {
    const target = pinLimits.point.map(
      (x, k) => x + (pinLimits.axis[k] * i) / 32,
    );
    const misses = candidates.map((ends) =>
      Math.max(
        ...ends.map((z) => Math.hypot(...target.map((x, k) => z[k] - x))),
      ),
    );
    const best = Math.min(...misses);
    const trial = shiftOutlet(s, i);
    expect(trial.check!.position!.miss).toBeCloseTo(best, 10);
    expect(!!trial.cmd).toBe(best <= 0.0345);
    if (trial.cmd) count++;
  }
  expect(count).toBe(95);
  expect(JSON.stringify(s)).toBe(old);
});
