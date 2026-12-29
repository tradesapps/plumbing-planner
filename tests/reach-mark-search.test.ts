import { expect, it } from "vitest";
import { connectorDemo } from "../src/reach/connector-demo";
import { applyConnectorPick } from "../src/reach/connector-search";
import { markSearch, markBounds } from "../src/reach/mark-search";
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
it("narrows all tape marks and checks a noninteger first roll at both saw extremes", () => {
  const s = connectorDemo();
  const result = markSearch(s, r);
  expect(result.found).toBe(1);
  expect(result.complete).toBe(true);
  expect(result.rows[0].best?.roll).toBeCloseTo(23.456);
  expect(result.rows[0].cut).toBe(4.25);
  const relaxed = { ...r, limits: { ...r.limits, position: 0.125 } };
  const wide = markSearch(s, relaxed);
  expect(wide.found).toBe(3);
  const goal = replay({ ...s.pose, gap: 2.75, roll: 23.456, turn: -75 });
  for (const x of wide.rows)
    if (x.best) {
      const next = applyConnectorPick(s, relaxed, x.best);
      expect(next.pose.gap).toBe(x.cut - 1.5);
      for (const roll of [-0.4, -0.13, 0, 0.4])
        for (const turn of [-0.5, 0, 0.5])
          for (const saw of [-r.saw, 0, r.saw]) {
            const actual = replay({
              ...next.pose,
              roll: next.pose.roll + roll,
              turn: next.pose.turn + turn,
              gap: next.pose.gap + saw,
            });
            const dist = (j: number) =>
              Math.hypot(...[j, j + 1, j + 2].map((i) => actual[i] - goal[i]));
            expect(dist(0)).toBeLessThan(0.125);
            expect(dist(3)).toBeLessThan(2 * Math.sin(Math.PI / 360));
            expect(-12 * actual[5]).toBeGreaterThan(
              0.25 * Math.hypot(actual[3], actual[4]),
            );
          }
    }
  expect(markSearch(s, { ...r, firstError: 0.5 }).status).toBe("excluded");
  expect(markSearch(s, { ...r, firstError: 0.5, saw: 0 }).found).toBe(1);
});
it("preserves a witness on cutoff and accounts for every deferred or unresolved mark", () => {
  const s = connectorDemo();
  const zero = markSearch(s, r, 0);
  expect(zero.status).toBe("budget_exhausted");
  expect(zero.deferred).toEqual(zero.bounds.candidates);
  const one = markSearch(s, r, 1);
  expect(one.found).toBe(1);
  expect(one.complete).toBe(false);
  expect(one.deferred).toHaveLength(2);
  const limited = markSearch(s, r, 12, 0);
  expect(limited.status).toBe("unresolved");
  expect(limited.rows[0].pending.length).toBeGreaterThan(0);
  expect(() => markSearch(s, r, 194)).toThrow();
});
it("keeps a first pin and refuses a held length", () => {
  const s = connectorDemo(),
    x = markSearch(s, r).rows[0].best!;
  const held = applyConnectorPick(s, r, x, "first");
  const pick = markSearch(held, { ...r, firstError: 10 }).rows[0].best!;
  expect(pick.roll).toBe(x.roll);
  const end = applyConnectorPick(held, r, pick, "pipe");
  expect(end.locks.first).toBe("pin");
  expect(() => markSearch(end, r)).toThrow();
});
it("encloses planted marks for both families, including added pipe and seams", () => {
  for (const angle of [22.5, 45] as const) {
    for (const gap of [0, 1 / 16, 2.75, 6.375, 12]) {
      const s = fresh();
      s.pose = { ...s.pose, angle, gap, tail: 2.5, roll: -179.99, turn: 73.42 };
      const x = remember(s, targetAt(s.pose));
      const req = { ...r, saw: 0, firstError: 0.02, error: 0.02, maxCut: 13.5 };
      expect(markBounds(x, req).candidates).toContain(gap + 1.5);
      const y = markSearch(x, req, 1);
      expect(y.rows[0].best?.cut).toBe(gap + 1.5);
      expect(applyConnectorPick(x, req, y.rows[0].best!).pose.tail).toBe(2.5);
    }
  }
});
