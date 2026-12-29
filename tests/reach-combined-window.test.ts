import { it, expect } from "vitest";
import { combinedWindow } from "../src/reach/combined-window";
import { connectorDemo } from "../src/reach/connector-demo";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("narrows the nominal interval and certifies the sixteenth mark", () => {
  const s = connectorDemo();
  const x = combinedWindow(s, r, 23.456, -75);
  expect(x.ticks).toEqual([4.25]);
  expect(x.witnesses).toHaveLength(2);
  expect(x.slices[0].interval![0]).toBeLessThan(4.221);
  expect(x.checked![0]).toBeCloseTo(4.245962, 5);
  expect(x.checked![1]).toBeCloseTo(4.25382, 5);
  expect(x.unresolved).toHaveLength(2);
  expect(s.locks.first).toBe("free");
  const y = combinedWindow(s, { ...r, firstError: 0.5 }, 23.456, -75);
  expect(y.checked).toBeNull();
  expect(y.ticks).toEqual([]);
});
it("retains a witness under cutoff and never certifies untested slices", () => {
  const s = connectorDemo();
  const zero = combinedWindow(s, r, 23.456, -75, 0);
  expect(zero.checked).toBeNull();
  expect(zero.status).toBe("unresolved");
  expect(zero.unresolved).toEqual([zero.possible]);
  const one = combinedWindow(s, r, 23.456, -75, 1);
  expect(one.checked![0]).toBe(one.checked![1]);
  expect(one.witnesses).toHaveLength(1);
  expect(one.ticks).toEqual([]);
  expect(() => combinedWindow(s, r, 23.456, -75, -1)).toThrow();
});
for (const angle of [22.5, 45] as const)
  it(
    "independently covers interior cuts and both roll errors through the seam " +
      angle,
    () => {
      const x = fresh();
      x.pose = { ...x.pose, angle, roll: 179.95, turn: -50, gap: 2.5 };
      const s = remember(x, targetAt(x.pose)),
        goal = replay(s.pose);
      const report = combinedWindow(
        s,
        { ...r, firstError: 0.1 },
        179.95,
        -50,
        16,
      );
      expect(report.slices[2].roll).toBeLessThan(-179);
      const [a, b] = report.checked!;
      for (const cut of [a, (a + b) / 2, b])
        for (const saw of [-r.saw, 0, r.saw])
          for (const drift of [-0.1, -0.03, 0, 0.1])
            for (const d of [-0.5, 0, 0.2, 0.5]) {
              const out = replay({
                ...s.pose,
                roll: 179.95 + drift,
                turn: -50 + d,
                gap: cut - 1.5 + saw,
              });
              const dist = (j: number) =>
                Math.hypot(...[j, j + 1, j + 2].map((i) => out[i] - goal[i]));
              expect(dist(0)).toBeLessThanOrEqual(r.limits.position);
              expect(
                (360 * Math.asin(dist(3) / 2)) / Math.PI,
              ).toBeLessThanOrEqual(1);
            }
      s.locks.first = "installed";
      expect(combinedWindow(s, r, 179.95, -50, 3).slices).toHaveLength(1);
      expect(() => combinedWindow(s, r, 170, -50)).toThrow();
      s.locks.pipe = "pin";
      expect(() => combinedWindow(s, r, 179.95, -50)).toThrow();
    },
  );
