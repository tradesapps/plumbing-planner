import { it, expect } from "vitest";
import { twoGuardedMarks } from "../src/reach/two-guarded-marks";
import { twoMarks } from "../src/reach/two-marks";
import { replay } from "./reach/reference";
import { read } from "../src/reach/session";
import doc from "../examples/two-guarded-marks.json";
const s = read(JSON.stringify(doc.start)),
  r = doc.commands[0],
  e = r.errors;
it("finds a different pair when nominal best has no spare connector stock", () => {
  const nominal = twoMarks(s, r.point, r);
  expect(nominal.count).toBe(2);
  expect(nominal.best!.connector).toBe(4.5625);
  const x = twoGuardedMarks(s, r.point, r, e);
  expect(x.count).toBe(1);
  expect(x.best!.fit.connector).toBe(4.5);
  expect(x.best!.fit.outlet).toBe(5.8125);
  expect(x.best!.range.position!.miss).toBeCloseTo(0.031489, 6);
  const zero = twoGuardedMarks(s, r.point, r, {
    turn: 0,
    outlet: 0,
    connector: 0,
  });
  expect(zero.count).toBe(2);
  expect(zero.best!.fit.miss).toBeCloseTo(nominal.best!.miss, 10);
});
it("counts every grid pair at a planted independent peak including the dial seam and full rotation", () => {
  for (const angle of [22.5, 45] as const)
    for (const center of [179.9, -21.13])
      for (const error of [0.25, 180]) {
        const job = { ...s, pose: { ...s.pose, angle, roll: 17.33 } };
        function end(connector: number, cut: number, turn: number) {
          const a = replay({ ...job.pose, gap: connector - 1.5, turn });
          return a.slice(0, 3).map((x, i) => x + a[i + 3] * (cut - 0.75));
        }
        const point = end(4.547, 5.783, center);
        const query = {
          minConnector: 4.2,
          maxConnector: 4.82,
          minCut: 5.52,
          maxCut: 6.01,
          tolerance: error === 180 ? 15 : 0.13,
          ...(error === 180
            ? {}
            : {
                axis: replay({ ...job.pose, turn: center }).slice(3),
                degrees: 1,
              }),
        };
        const x = twoGuardedMarks(job, point, query, { ...e, turn: error });
        let least = Infinity,
          count = 0;
        for (let i = 68; i <= 76; i++)
          for (let j = 89; j <= 96; j++) {
            let worst = 0;
            for (const a of [-0.01, 0.01])
              for (const b of [-0.01, 0.01])
                for (const sign of [-1, 1]) {
                  const d = end(i / 16 + a, j / 16 + b, center + sign * error);
                  worst = Math.max(
                    worst,
                    Math.hypot(...d.map((z, k) => z - point[k])),
                  );
                }
            if (worst <= query.tolerance + 1e-9) count++;
            least = Math.min(worst, least);
          }
        expect(x.count).toBe(count);
        expect(x.best!.range.position!.miss).toBeCloseTo(least, 10);
        if (error === 180) expect(x.turns).toEqual([[-180, 180]]);
        else expect(x.best!.fit.pose.turn).toBeCloseTo(center, 10);
      }
});
it("shifts inward at a direction boundary and reports exhausted stock and turns separately", () => {
  const point = replay({ ...s.pose, turn: 87, gap: 3 });
  const q = point.slice(0, 3).map((x, i) => x + 5 * point[3 + i]);
  const x = twoGuardedMarks(s, q, r, e);
  expect(x.count).toBe(0);
  expect(x.best!.fit.pose.turn).toBeCloseTo(62.3633192846, 7);
  expect(x.best!.range.direction!.margin).toBeCloseTo(0, 8);
  expect(twoGuardedMarks(s, q, r, { ...e, turn: 3 }).failure).toMatch(/roll/);
  expect(twoGuardedMarks(s, q, r, { ...e, connector: 2 }).failure).toMatch(
    /saw/,
  );
  expect(() =>
    twoGuardedMarks({ ...s, locks: { ...s.locks, pipe: "pin" } }, q, r, e),
  ).toThrow(/free/);
});
