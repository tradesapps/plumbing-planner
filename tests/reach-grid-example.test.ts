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
