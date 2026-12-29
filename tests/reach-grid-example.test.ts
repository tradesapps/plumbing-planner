import { it, expect } from "vitest";
import {
  gridExample,
  gridStudy,
  keepGrid,
  gridTrial,
} from "../src/reach/grid-example";
import { read, apply } from "../src/reach/session";
it("draws one signed tick position per verified pair and replays every selection", () => {
  const s = gridExample();
  const study = gridStudy(s);
  expect(study.initial).toMatchObject({
    rank: 1,
    nominalRank: 13,
    x: 11,
    y: 2,
  });
  expect(study.nearest?.nominalRank).toBe(1);
  expect(new Set(study.rows.map((c) => [c.x, c.y].join())).size).toBe(75);
  for (const r of study.rows) {
    const t = gridTrial(s, study, r);
    expect(t.pose.roll).toBeCloseTo(r.y * 3, 9);
    expect(t.pose.turn).toBeCloseTo(-r.x * 3, 9);
    expect(t.check.end?.status).toBe("covered");
  }
  expect(s.pose.turn).toBe(-15);
});
it("keeps a single row after pinning, applies the next turn and rejects stale suggestions", () => {
  const s = gridExample(),
    a = gridStudy(s);
  const pinned = read(JSON.stringify(keepGrid(s, a, a.initial, true)));
  const b = gridStudy(pinned);
  expect(b.initial.choice.turn).toBe(-33);
  expect(b.rows.every((row) => row.y === 2 && row.choice.lead === null)).toBe(
    true,
  );
  expect(() => keepGrid(pinned, a, a.initial)).toThrow();
  expect(() => keepGrid(pinned, b, a.initial)).toThrow();
  const changed = keepGrid(
    pinned,
    b,
    b.rows.find((r) => r.choice.turn !== -33)!,
  );
  expect(changed.pose.roll).toBe(6);
  expect(changed.locks.first).toBe("pin");
  expect(changed.outlet).toEqual(pinned.outlet);
  const installed = apply(changed, {
    type: "lock",
    part: "first",
    state: "installed",
  });
  const c = gridStudy(installed);
  expect(c.rows.every((row) => row.y === 2)).toBe(true);
  expect(() => keepGrid(installed, c, c.initial, true)).toThrow();
});

import { gridMiss } from "../src/reach/grid-example";
import { replay } from "./reach/reference";
it("independently reproduces all demonstrated misses, including with a fixed first roll", () => {
  const s = gridExample(),
    a = gridStudy(s);
  const b = gridStudy(keepGrid(s, a, a.initial, true));
  const target = replay(s.pose);
  const reasons = new Set();
  for (const study of [a, b])
    for (const r of study.rows) {
      const m = gridMiss(study.source, study, r);
      if (!r.failure) {
        expect(m).toBeUndefined();
        continue;
      }
      if (!m) throw Error("Missing demonstration");
      reasons.add(m.reason);
      if (study.held) expect(m.first).toBe(0);
      const [x, y, z, u, v, w] = replay(m.pose);
      const independent =
        m.reason === "position"
          ? Math.hypot(x - target[0], y - target[1], z - target[2])
          : m.reason === "direction"
            ? (180 / Math.PI) *
              Math.acos(u * target[3] + v * target[4] + w * target[5])
            : (-12 * w) / Math.hypot(u, v);
      expect(m.value).toBeCloseTo(independent, 9);
      expect(m.grade ? independent < 0.25 : independent > m.limit).toBe(true);
    }
  expect(reasons).toEqual(new Set(["exit", "direction", "position"]));
  expect(gridMiss(s, a, a.initial)?.value).toBeCloseTo(20.000021040133397, 9);
  expect(s.pose.roll).toBe(0);
});

import { measuredFirst, remainingTurns } from "../src/reach/grid-example";
it("holds the measured installation off-grid and checks every remaining mark independently", () => {
  const s = gridExample();
  const installed = read(JSON.stringify(measuredFirst(s, 6.375)));
  expect(installed.pose).toEqual({ ...s.pose, roll: 6.375 });
  expect(installed.outlet).toEqual(s.outlet);
  const study = gridStudy(installed);
  const target = replay(s.pose);
  const valid: number[] = [];
  for (let turn = -180; turn < 180; turn += 3) {
    // Independent sample check at 0.01° spacing including both error limits.
    let pass = true;
    for (let k = -50; k <= 50; k++) {
      const [x, y, z, u, v, w] = replay({
        ...installed.pose,
        turn: turn + k / 100,
      });
      if (
        (-12 * w) / Math.hypot(u, v) < 0.25 ||
        Math.hypot(x - target[0], y - target[1], z - target[2]) > 1.2 ||
        u * target[3] + v * target[4] + w * target[5] <
          Math.cos((20 * Math.PI) / 180)
      ) {
        pass = false;
        break;
      }
    }
    if (pass) valid.push(turn);
  }
  expect(valid.length).toBeGreaterThan(1);
  expect(study.rows.map((r) => r.choice.turn).sort((a, b) => a - b)).toEqual(
    valid,
  );
  for (const r of study.rows) {
    const next = keepGrid(installed, study, r);
    expect(next.pose.roll).toBe(6.375);
    expect(next.locks.first).toBe("installed");
    expect(next.outlet).toEqual(s.outlet);
  }
  expect(() => measuredFirst(installed, 6)).toThrow();
  const corrected = apply(installed, { type: "correct", part: "first" });
  expect(corrected.locks.first).toBe("pin");
  expect(() => measuredFirst(corrected, 6)).toThrow();
  expect(() =>
    apply(installed, { type: "lock", part: "first", state: "free" }),
  ).toThrow();
  for (const v of [Infinity, NaN, 180.1, -181])
    expect(() => measuredFirst(s, v)).toThrow();
});
it("keeps the actual record even when all 120 marks miss", () => {
  const s = measuredFirst(gridExample(), 100);
  expect(gridStudy(s).rows).toHaveLength(0);
  expect(remainingTurns(s).connectorOK).toBe(false);
  expect(s.pose.turn).toBe(-15);
  expect(s.locks.first).toBe("installed");
});
it("distinguishes the empty tape grid from a continuous nominal turn", () => {
  const s = measuredFirst(gridExample(), 17.75);
  expect(gridStudy(s).result).toMatchObject({
    verified: 0,
    tested: 120,
    unresolved: 0,
  });
  const [[lo, hi]] = remainingTurns(s).intervals;
  expect(lo).toBeCloseTo(-41.26894, 4);
  expect(hi).toBeCloseTo(-38.79466, 4);
});
