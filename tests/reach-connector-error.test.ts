import { it, expect } from "vitest";
import { connectorError } from "../src/reach/connector-error";
import { targetAt } from "../src/reach/solve";
import { fresh, remember } from "../src/reach/session";
import { replay } from "./reach/reference";
import {
  searchConnector,
  applyConnectorPick,
} from "../src/reach/connector-search";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
function planted() {
  const x = fresh();
  x.pose = { ...x.pose, trap: 0, lead: 1, roll: 23.456, turn: -75, gap: 2.75 };
  return remember(x, targetAt(x.pose));
}
it("covers joint roll and length interiors against independent measurements", () => {
  const s = planted(),
    goal = replay(s.pose);
  const a = connectorError(s, s.pose, "new", r);
  expect(a.status).toBe("covered");
  const d = Math.max(...a.checks.map((x) => x.upper!.distance));
  expect(d).toBeLessThan(0.0602);
  for (const saw of [-1, -0.66, 0, 0.25, 1])
    for (let i = -5; i <= 5; i++)
      for (let k = -5; k <= 5; k++) {
        const out = replay({
          ...s.pose,
          gap: s.pose.gap + saw * r.saw,
          roll: s.pose.roll + (i * r.firstError) / 5,
          turn: s.pose.turn + (k * r.error) / 5,
        });
        const dist = (j: number) =>
          Math.hypot(...[j, j + 1, j + 2].map((n) => out[n] - goal[n]));
        expect(dist(0)).toBeLessThanOrEqual(d);
        expect((360 * Math.asin(dist(3) / 2)) / Math.PI).toBeLessThan(1);
        expect(-12 * out[5]).toBeGreaterThan(0.25 * Math.hypot(out[3], out[4]));
      }
});
it("replays a failing witness and distinguishes reuse from a new cut", () => {
  const s = planted(),
    goal = replay(s.pose);
  const request = { ...r, firstError: 0.5 };
  const a = connectorError(s, s.pose, "new", request);
  expect(a.status).toBe("miss");
  const { cut, failure } = a.failure!;
  const out = replay({
    ...s.pose,
    gap: cut - 1.5,
    roll: failure.roll,
    turn: failure.turn,
  });
  const distance = Math.hypot(...[0, 1, 2].map((i) => out[i] - goal[i]));
  expect(distance).toBeCloseTo(0.0689569195, 8);
  expect(distance).toBeGreaterThan(r.limits.position);
  const reuse = connectorError(s, s.pose, "existing", request);
  expect(reuse.checks).toHaveLength(1);
  expect(reuse.saw).toBe(0);
  s.locks.first = "installed";
  expect(connectorError(s, s.pose, "new", request).status).toBe("covered");
});
it("blocks an exit or connector fall failure even with loose outlet bounds", () => {
  const s = planted();
  const q = { ...r, limits: { position: 100, direction: 180 }, firstError: 4 };
  const bad = connectorError(s, { ...s.pose, roll: 87 }, "existing", q);
  expect(bad.failure?.failure.part).toBe("connector");
  expect(
    connectorError(s, { ...s.pose, roll: 0, turn: 0 }, "existing", q).failure
      ?.failure.part,
  ).toBe("exit");
  expect(() => connectorError(s, s.pose, "new", { ...q, saw: 1 })).toThrow();
});
it("screens the same midpoint on search and on explicit application before pinning", () => {
  const x = planted();
  const s = { ...x, pose: { ...x.pose, roll: -28, turn: 0, gap: 3.25 } };
  const pass = searchConnector(s, r, 1);
  const selected = pass.best!;
  expect(selected.roll).toBeCloseTo(23.456, 8);
  expect(applyConnectorPick(s, r, selected, "first").locks.first).toBe("pin");
  const miss = { ...r, firstError: 0.5 };
  const bad = searchConnector(s, miss, 1);
  expect(bad.best).toBeUndefined();
  expect(bad.rows[0].missed).toBe(1);
  expect(bad.incomplete).toBe(true);
  expect(() => applyConnectorPick(s, miss, selected, "first")).toThrow(
    /Combined/,
  );
  expect(s.locks.first).toBe("free");
  expect(() => searchConnector(s, { ...r, firstError: -1 })).toThrow();
});
