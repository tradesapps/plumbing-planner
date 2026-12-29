import { it, expect } from "vitest";
import { commonPair } from "../src/reach/common-pair";
import { connectorDemo } from "../src/reach/connector-demo";
import { applyConnectorPick } from "../src/reach/connector-search";
import { firstAt } from "../src/reach/pair-map";
import { planConnector } from "../src/reach/lab-connector";
import { connectorError } from "../src/reach/connector-error";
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
it("separates a sixteenth-mark witness, disjoint length ranges and disjoint turns", () => {
  const s = connectorDemo(),
    x = 23.456;
  const yes = commonPair(s, r, x);
  expect(yes.best?.cut).toBe(4.25);
  expect(yes.status).toBe("found");
  const no = commonPair(s, { ...r, firstError: 0.43 }, x);
  expect(no.status).toBe("excluded");
  expect(no.possible).toHaveLength(1);
  expect(no.pending).toHaveLength(0);
  // Audit the partition. Any valid solution must survive the tested
  // first settings at turns common to every setting in that cell.
  const cells = no.excluded.sort((a, b) => a.arc[0] - b.arc[0]);
  let cursor = no.possible[0][0];
  for (const cell of cells) {
    expect(cell.arc[0]).toBe(cursor);
    cursor = cell.arc[1];
    // Independently reconstruct the incompatible cuts from four
    // actual poses shared by every nominal turn in this cell.
    const goal = replay({ ...s.pose, roll: x, turn: -75, gap: 2.75 });
    const mid = (cell.arc[0] + cell.arc[1]) / 2;
    const half = r.error - (cell.arc[1] - cell.arc[0]) / 2;
    let lo = 1.5 + r.saw,
      hi = r.maxCut - r.saw;
    for (const roll of [x - 0.43, x + 0.43])
      for (const turn of [mid - half, mid + half]) {
        const at = (gap: number) => replay({ ...s.pose, roll, turn, gap });
        const start = at(0),
          end = at(1);
        const v = [0, 1, 2].map((i) => end[i] - start[i]);
        const offset = [0, 1, 2].map((i) => goal[i] - start[i]);
        const axial = v.reduce((sum, d, i) => sum + d * offset[i], 0);
        const radial = Math.hypot(...offset.map((n, i) => n - v[i] * axial));
        if (radial > r.limits.position) {
          lo = Infinity;
          continue;
        }
        const allowance =
          Math.sqrt(r.limits.position ** 2 - radial ** 2) - r.saw;
        lo = Math.max(lo, 1.5 + axial - allowance);
        hi = Math.min(hi, 1.5 + axial + allowance);
      }
    expect(lo).toBeGreaterThan(hi + 1e-9);
    expect(cell.commonError).toBeGreaterThan(0);
    if (cell.cuts.every((x) => x !== null)) {
      expect(Math.max(...cell.cuts.map((c) => c![0]))).toBeGreaterThan(
        Math.min(...cell.cuts.map((c) => c![1])),
      );
    }
  }
  expect(cursor).toBe(no.possible[0][1]);
  const direct = commonPair(s, { ...r, firstError: 0.5 }, x);
  expect(direct.status).toBe("excluded");
  expect(direct.possible).toEqual([]);
});
it("finds a shared length and turn after both an aligned miss and early cutoff", () => {
  const s = connectorDemo(),
    roll = 23.411,
    req = { ...r, firstError: 0.425 };
  const old = planConnector(firstAt(s, roll), req).resize!;
  expect(connectorError(s, old.pose, "new", req).status).toBe("miss");
  const limited = commonPair(s, req, roll, 1);
  expect(limited.status).toBe("budget_exhausted");
  expect(limited.pending.length).toBeGreaterThan(0);
  const x = commonPair(s, req, roll, 48);
  expect(x.best).toBeDefined();
  const next = applyConnectorPick(s, req, x.best!, "first");
  expect(next.pose.roll).toBe(roll);
  expect(next.locks.first).toBe("pin");
  const goal = replay({ ...next.pose, roll: 23.456, turn: -75, gap: 2.75 });
  for (const first of [-0.425, 0, 0.32, 0.425])
    for (const second of [-0.5, -0.33, 0, 0.5])
      for (const saw of [-r.saw, 0, r.saw]) {
        const out = replay({
          ...next.pose,
          roll: roll + first,
          turn: next.pose.turn + second,
          gap: next.pose.gap + saw,
        });
        const dist = (j: number) =>
          Math.hypot(...[j, j + 1, j + 2].map((i) => out[i] - goal[i]));
        expect(dist(0)).toBeLessThan(r.limits.position);
        expect((360 * Math.asin(dist(3) / 2)) / Math.PI).toBeLessThan(
          r.limits.direction,
        );
        expect(-12 * out[5]).toBeGreaterThan(0.25 * Math.hypot(out[3], out[4]));
      }
});
it("respects locks and budget through both dial seams", () => {
  const x = fresh();
  x.pose = { ...x.pose, angle: 22.5, turn: 179.9, roll: 179.99, gap: 2.75 };
  const s = remember(x, targetAt(x.pose));
  const req = { ...r, firstError: 0.1 };
  const zero = commonPair(s, req, 179.99, 0);
  expect(zero.status).toBe("budget_exhausted");
  expect(zero.pending).toEqual(zero.possible);
  expect(commonPair(s, req, 179.99).best).toBeDefined();
  s.locks.first = "installed";
  const held = commonPair(s, req, 179.99);
  expect(held.first).toBe(0);
  expect(applyConnectorPick(s, req, held.best!).locks.first).toBe("installed");
  expect(() => commonPair(s, req, 170)).toThrow();
  expect(() => commonPair(s, req, 179.99, 257)).toThrow();
  s.locks.pipe = "pin";
  expect(() => commonPair(s, req, 179.99)).toThrow();
});
