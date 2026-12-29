import { it, expect } from "vitest";
import doc from "../examples/side-map.json";
import { pinStart } from "../src/reach/pin-walk";
import { targetPlane, sideMap } from "../src/reach/side-map";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";
import { Vector3 } from "three";
const r = doc.commands[1],
  e = r.errors,
  point = r.point;
const s = placeOutlet(pinStart(), {
  ...doc.commands[0],
  type: "placeTwo",
  pin: "pipe",
});
it("checks the sample labels and replays without mutating the job", () => {
  const before = JSON.stringify(s);
  const m = sideMap(s, point, r, e, 0.005, 20, [0.021, -0.011]);
  expect(m.counts).toEqual({
    keep: 275,
    tape: 0,
    fine: 157,
    continuous: 31,
    miss: 1218,
  });
  expect(m.selected.choice!.cut).toBe(5.8125);
  const plane = targetPlane(s, point, r, e);
  for (const [i, row] of m.rows.entries())
    for (const [j, kind] of row.entries()) {
      if (kind === "miss") continue;
      const x = plane.probe([(j - 20) * 0.005, (20 - i) * 0.005]);
      const { pose, cmd } = x.choice!;
      expect(placeOutlet(s, cmd).locks).toEqual(s.locks);
      expect(pose.gap).toBe(s.pose.gap);
      expect(pose.tail === s.pose.tail).toBe(kind === "keep");
      for (const dc of [-0.01, 0.01])
        for (const dl of [-0.01, 0.01])
          for (const t of [-0.25, 0.25]) {
            const v = replay({
              ...pose,
              turn: pose.turn + t,
              gap: pose.gap + dc,
            });
            const delta = x.target.map(
              (a, k) => v[k] + v[k + 3] * (pose.tail! + dl) - a,
            );
            expect(Math.hypot(...delta)).toBeLessThanOrEqual(0.0345 + 1e-9);
          }
    }
  expect(JSON.stringify(s)).toBe(before);
}, 10000);
it("recovers exact off-grid hits even if all grid points miss", () => {
  for (const angle of [45, 22.5] as const) {
    const pose = { ...s.pose, angle };
    const job = {
      ...s,
      pose,
      locks: { ...s.locks, pipe: "installed" as const },
    };
    const v = replay(pose),
      axis = v.slice(3),
      [x, y, z] = axis;
    const h = Math.hypot(x, y);
    const right = [-y / h, x / h, 0],
      up = [(-z * x) / h, (-z * y) / h, h];
    const origin = axis.map(
      (a, i) => v[i] + a * pose.tail! - 0.0023 * right[i] + 0.00342 * up[i],
    );
    const limits = { ...r, axis, tolerance: 1e-6, degrees: 0 };
    const m = sideMap(
      job,
      origin,
      limits,
      { turn: 0, outlet: 0, connector: 0 },
      0.01,
      3,
      [0.0023, -0.00342],
    );
    expect(m.counts.miss).toBe(49);
    expect(m.selected.kind).toBe("keep");
    expect(m.selected.choice!.pose.turn).toBeCloseTo(60, 8);
    expect(placeOutlet(job, m.selected.choice!.cmd).locks.pipe).toBe(
      "installed",
    );
  }
});
it("keeps a vertical frame finite and requires a held connector and valid grid", () => {
  const p = targetPlane(s, point, { ...r, axis: [0, 0, -1] }, e);
  expect(p.frame.horizontal).toEqual([-1, 0, 0]);
  expect(new Vector3(...p.frame.up).length()).toBeCloseTo(1);
  expect(() => p.probe([Infinity, 0])).toThrow();
  expect(() => sideMap(pinStart(), point, r, e, 0.01, 3, [0, 0])).toThrow(
    /held connector/,
  );
  expect(() => sideMap(s, point, r, e, 0.01, 25, [0, 0])).toThrow();
});
import { replayWalk } from "../src/reach/pin-walk";
it("verifies sideways walkthrough saves from the original pin only", () => {
  const pin = replayWalk([1]).s;
  const same = replayWalk([1, 0], false, [0.021, -0.011]);
  const next = replayWalk([1, 0], false, [0.05, -0.09]);
  expect(same.s.pose.turn).not.toBe(pin.pose.turn);
  expect(same.s.pose.tail).toBe(pin.pose.tail);
  expect(next.s.pose.tail).not.toBe(pin.pose.tail);
  for (const x of [same, next]) {
    expect(x.s.locks).toEqual(pin.locks);
    expect(placeOutlet(pin, x.replay.commands[1])).toEqual(x.s);
  }
  for (const invalid of [
    [0.1, 0.1],
    [0, 0],
    [0.01, Infinity],
    [0.11, 0.02],
  ] as [number, number][])
    expect(() => replayWalk([1, 0], false, invalid)).toThrow();
  expect(() => replayWalk([1, 129], false, [0.021, -0.011])).toThrow();
});
import { sidewaysMap, sideways } from "../src/reach/pin-walk";
it("rebuilds three-dimensional moves against the pinned pose and original direction", () => {
  const pin = replayWalk([1]).s;
  const [x, y, z] = r.axis,
    h = Math.hypot(x, y);
  const right = [-y / h, x / h, 0],
    up = [(-z * x) / h, (-z * y) / h, h];
  for (const [ticks, cut] of [
    [-96, 2.8125],
    [0, 5.8125],
    [1, 5.84375],
    [8, 6.0625],
    [32, 6.8125],
    [93, 8.71875],
  ]) {
    const { s: next, replay: out } = replayWalk(
      [1, ticks],
      false,
      [0.021, -0.011],
    );
    const cmd = out.commands[1];
    expect(cmd.axis).toEqual(r.axis);
    expect(cmd.cut).toEqual(cut);
    expect(next.locks).toEqual(pin.locks);
    cmd.point.forEach((a, i) =>
      expect(a).toBeCloseTo(
        point[i] + (ticks / 32) * r.axis[i] + 0.021 * right[i] - 0.011 * up[i],
        11,
      ),
    );
    expect(placeOutlet(pin, cmd)).toEqual(next);
  }
  expect(sidewaysMap(pin, 128).counts.miss).toEqual(1681);
  expect(sideways(pin, [0.021, -0.011], 128).choice).toBeNull();
  expect(() => replayWalk([1, 128], false, [0.021, -0.011])).toThrow();
  expect(() => replayWalk([1, NaN], false, [0.021, -0.011])).toThrow();
});
