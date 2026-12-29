import { expect, it } from "vitest";
import { twoMarks } from "../src/reach/two-marks";
import { read } from "../src/reach/session";
import { replay } from "./reach/reference";
import ex from "../examples/two-marks.json";
import { fraction } from "../src/reach/two-mark-panel";
const s = read(JSON.stringify(ex.start));
const cmd = ex.commands[0];
it("finds both solutions when independently rounding the nearest cuts misses", () => {
  const x = twoMarks(s, cmd.point, cmd);
  expect(x.rounded!.inside).toBe(false);
  expect(x.count).toBe(2);
  expect(x.rows.map((r) => [r.connector, r.first, r.last])).toEqual([
    [4.5, 5.8125, 5.8125],
    [4.5625, 5.75, 5.75],
  ]);
  expect(fraction(x.best!.connector)).toBe("4 9/16″");
  expect(x.best!.miss).toBeCloseTo(0.01407346549, 9);
  expect(twoMarks(s, cmd.point, { ...cmd, tolerance: 0.001 }).count).toBe(0);
  expect(
    twoMarks(s, cmd.point, { ...cmd, tolerance: 0.001 }).free!.inside,
  ).toBe(true);
});
it("matches every feasible pair against independent exhaustive tape replay at an exact axis", () => {
  let count = 0;
  for (const angle of [22.5, 45] as const) {
    const state = { ...s, pose: { ...s.pose, angle } };
    const p = { ...state.pose, turn: 43.1289, gap: 3.024 };
    const end = replay(p),
      axis = end.slice(3),
      point = end.slice(0, 3).map((v, i) => v + 5.021 * axis[i]);
    const r = { ...cmd, axis, point, degrees: 0, tolerance: 0.125 };
    const out = twoMarks(state, point, r);
    const pairs: number[][] = [];
    let best = Infinity;
    for (let i = r.minConnector * 16; i <= r.maxConnector * 16; i++) {
      const goal = replay({ ...p, gap: i / 16 - 1.5 });
      for (let j = r.minCut * 16; j <= r.maxCut * 16; j++) {
        const miss = Math.hypot(
          ...point.map((v, k) => goal[k] + (j / 16 - 0.75) * goal[k + 3] - v),
        );
        if (miss <= r.tolerance) pairs.push([i / 16, j / 16]);
        best = Math.min(best, miss);
        count++;
      }
    }
    expect(out.count).toBe(pairs.length);
    expect(out.best!.miss).toBeCloseTo(best, 10);
    expect(
      out.rows.flatMap((row) =>
        Array.from({ length: row.count }, (_, i) => [
          row.connector,
          row.first + i / 16,
        ]),
      ),
    ).toEqual(pairs);
  }
  console.log("Independent cut pairs", count);
});
it("respects stock, grade and existing off-mark holds", () => {
  const x = structuredClone(s);
  x.locks.pipe = "installed";
  x.pose.gap = 3.028;
  expect(twoMarks(x, cmd.point, cmd).failure).toMatch(/connector marks/);
  expect(twoMarks(s, cmd.point, { ...cmd, minimumFall: 10 }).failure).toMatch(
    /fall/,
  );
  expect(
    twoMarks(s, cmd.point, { ...cmd, minCut: 5.76, maxCut: 5.79 }).failure,
  ).toMatch(/outlet marks/);
  const only = twoMarks(s, cmd.point, { ...cmd, minCut: 5.75, maxCut: 5.75 });
  expect(only.count).toBe(1);
  expect(only.best!.outlet).toBe(5.75);
});
