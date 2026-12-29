import { it, expect } from "vitest";
import { firstMap } from "../src/reach/first-map";
import { connectorDemo } from "../src/reach/connector-demo";
import { applyConnectorPick } from "../src/reach/connector-search";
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
const planted = { angle: 45, trap: 0, roll: 23.456, turn: -75, gap: 2.75 };
const goal = replay(planted);
it("covers real intervals with a single pair per interval, leaving both narrow boundaries open", () => {
  const s = connectorDemo(),
    map = firstMap(s, r);
  expect(map.probe?.cut).toBe(4.25);
  expect(map.status).toBe("unresolved");
  expect(map.covered).toHaveLength(10);
  expect(map.pending).toHaveLength(2);
  const partition = [
    ...map.covered.map((c) => c.arc),
    ...map.excluded.map((c) => c.arc),
    ...map.pending,
  ].sort(([a], [b]) => a - b);
  let cursor = map.possible[0][0];
  for (const [a, b] of partition) {
    expect(a).toBe(cursor);
    cursor = b;
  }
  expect(cursor).toBe(map.possible[0][1]);
  for (const {
    arc: [a, b],
    pair,
  } of map.covered) {
    for (const nominal of [a, (a + b) / 2, b]) {
      const x = applyConnectorPick(s, r, { ...pair, roll: nominal }, "first");
      expect(x.pose.roll).toBe(nominal);
      for (const drift of [-0.4, -0.17, 0, 0.3, 0.4])
        for (const delta of [-0.5, 0, 0.5])
          for (const saw of [-r.saw, 0, r.saw]) {
            const actual = replay({
              ...x.pose,
              roll: nominal + drift,
              turn: pair.turn + delta,
              gap: x.pose.gap + saw,
            });
            const dist = (j: number) =>
              Math.hypot(...[j, j + 1, j + 2].map((i) => actual[i] - goal[i]));
            expect(dist(0)).toBeLessThanOrEqual(1 / 16);
            expect(dist(3)).toBeLessThanOrEqual(2 * Math.sin(Math.PI / 360));
            expect(-12 * actual[5]).toBeGreaterThanOrEqual(
              0.25 * Math.hypot(actual[3], actual[4]),
            );
          }
    }
  }
});
it("independently bounds outlet miss for a shared actual roll on each excluded half", () => {
  const map = firstMap(connectorDemo(), { ...r, firstError: 0.5 });
  expect(map.status).toBe("excluded");
  expect(map.excluded).toHaveLength(2);
  expect(map.pending).toEqual([]);
  for (const {
    arc: [a, b],
    shared,
  } of map.excluded) {
    const m = (a + b) / 2,
      roll = m + (m < 23.456 ? -shared : shared);
    expect(Math.max(Math.abs(a - roll), Math.abs(b - roll))).toBeLessThan(0.5);
    // Project the outlet orbit onto the plane normal to the connector.
    // Even with the optimum cut and the target at the angular midpoint,
    // one angle extreme has at least half a degree of radial separation.
    // Independently the worst saw extreme adds at least 1/32 axially.
    const at = (turn: number, gap = 0) =>
      replay({ ...planted, roll, turn, gap }).slice(0, 3);
    const center = at(0).map((x, i) => (x + at(180)[i]) / 2);
    const v = at(0, 1).map((x, i) => x - at(0)[i]);
    const d = center.map((x, i) => goal[i] - x);
    const axial = d.reduce((a, x, i) => a + x * v[i], 0);
    const rho = Math.hypot(...d.map((x, i) => x - v[i] * axial));
    const radius = Math.hypot(...at(0).map((x, i) => x - center[i]));
    const miss = Math.hypot(
      rho - radius,
      r.saw,
      2 * Math.sqrt(radius * rho) * Math.sin(Math.PI / 720),
    );
    expect(miss).toBeGreaterThan(0.06277);
  }
});
it("does not extrapolate from one failed roll or one projected witness", () => {
  const s = connectorDemo();
  const no = firstMap(s, r, 0);
  expect(no.pending).toEqual(no.possible);
  expect(no.searches).toBe(0);
  expect(firstMap(s, r, 1).probe?.roll).toBe(23.456);
  const partial = firstMap(s, { ...r, firstError: 0.43 }, 1, 48);
  expect(partial.probe).toBeUndefined();
  expect(partial.status).toBe("budget_exhausted");
  expect(partial.excluded).toHaveLength(0);
  expect(partial.pending).toHaveLength(2);
  expect(() => firstMap(s, r, -1)).toThrow();
  expect(() => firstMap(s, r, 10, 0)).toThrow();
});
it("joins seam before shrinking, honors an installed first and refuses locked pipe", () => {
  const s = fresh();
  s.pose = { ...s.pose, angle: 22.5, turn: 179.9, roll: 179.99, gap: 2.75 };
  const x = remember(s, targetAt(s.pose)),
    req = { ...r, firstError: 0.1 };
  const map = firstMap(x, req, 12);
  expect(map.possible[0][0]).toBe(-180);
  expect(map.possible.at(-1)![1]).toBe(180);
  expect(map.probe?.roll).toBeCloseTo(179.99);
  x.locks.first = "installed";
  const held = firstMap(x, req);
  expect(held.drift).toBe(0);
  expect(held.covered[0].arc).toEqual([179.99, 179.99]);
  expect(applyConnectorPick(x, req, held.covered[0].pair).locks.first).toBe(
    "installed",
  );
  x.locks.pipe = "pin";
  expect(() => firstMap(x, r)).toThrow();
});
it("reuses the measured length for every placement even where a new cut fails", () => {
  const s = connectorDemo();
  const request = { ...r, firstError: 0.5 };
  const map = (budget = 64) =>
    firstMap(s, request, budget, 16, 0.001, "existing");
  expect(map().status).toBe("excluded");
  s.pose.gap = 2.75;
  expect(firstMap(s, request).status).toBe("excluded");
  expect(map(0).status).toBe("budget_exhausted");
  const x = map();
  expect(x.covered).toHaveLength(8);
  expect(x.pending).toHaveLength(2);
  const noStock = { ...request, maxCut: 1.5, saw: 2 };
  expect(firstMap(s, noStock, 64, 16, 0.001, "existing")).toEqual(x);
  for (const {
    arc: [a, b],
    pair,
  } of x.covered) {
    expect(pair.mode).toBe("existing");
    expect(pair.cut).toBe(4.25);
    for (const roll of [a, (a + b) / 2, b]) {
      const next = applyConnectorPick(s, noStock, { ...pair, roll }, "first");
      expect(next.pose.gap).toBe(2.75);
      expect(next.locks.pipe).toBe("free");
      for (const e of [-0.5, 0, 0.22, 0.5])
        for (const d of [-0.5, 0, 0.5]) {
          const actual = replay({
            ...next.pose,
            roll: roll + e,
            turn: pair.turn + d,
          });
          const dist = (j: number) =>
            Math.hypot(...[j, j + 1, j + 2].map((i) => actual[i] - goal[i]));
          expect(dist(0)).toBeLessThan(1 / 16);
          expect(dist(3)).toBeLessThan(2 * Math.sin(Math.PI / 360));
          expect(-12 * actual[5]).toBeGreaterThan(
            0.25 * Math.hypot(actual[3], actual[4]),
          );
        }
    }
  }
  const held = applyConnectorPick(s, request, x.probe!);
  held.locks.pipe = "installed";
  const locked = firstMap(held, request, 1, 16, 0.001, "existing");
  expect(locked.drift).toBe(0);
  expect(locked.covered[0].pair.roll).toBe(held.pose.roll);
  expect(
    applyConnectorPick(held, request, locked.covered[0].pair).locks.pipe,
  ).toBe("installed");
  expect(() => firstMap(held, request)).toThrow();
});
