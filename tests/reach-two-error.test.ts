import { it, expect } from "vitest";
import { twoError, checkTwoSetting } from "../src/reach/two-error";
import { placeOutlet, type PlaceOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";
import { read } from "../src/reach/session";
import doc from "../examples/two-error.json";
const s = read(JSON.stringify(doc.start)),
  r = doc.commands[0],
  e = r.errors;
const pose = {
  ...s.pose,
  turn: 60,
  gap: r.connector - 1.5,
  tail: r.cut - 0.75,
};
function end(p: typeof pose) {
  const o = replay(p);
  return o.slice(0, 3).map((v, i) => v + p.tail * o[i + 3]);
}
function miss(p: typeof pose, point: number[]) {
  return Math.hypot(...end(p).map((v, i) => v - point[i]));
}
it("bounds errors at both tape pairs and enforces the same rule on replay", () => {
  for (const [c, l] of [
    [4.5625, 5.75],
    [4.5, 5.8125],
  ]) {
    const { fit, range } = checkTwoSetting(s, r.point, r, 60, c, l, e);
    console.log(c, l, range.position!.miss, range.covered);
    expect(range.position!.miss).toBeGreaterThan(fit.miss);
    const a = twoError(s, r.point, r, fit.pose, {
      turn: 0,
      connector: 0,
      outlet: 0,
    });
    expect(a.position!.miss).toBeCloseTo(fit.miss, 12);
  }
  const cmd = { ...r, type: "placeTwo", pin: "pipe" } as PlaceOutlet;
  expect(placeOutlet(s, cmd).locks.pipe).toBe("pin");
  expect(() =>
    placeOutlet(s, { ...cmd, errors: { ...e, turn: 2 } } as PlaceOutlet),
  ).toThrow();
});
it("includes an interior half-turn and angular maximum across the seam", () => {
  const p = { ...pose, turn: 170 };
  const goal = end({ ...p, turn: 0 });
  const q = {
    ...r,
    minimumFall: undefined,
    axis: [1, 0, 0],
    degrees: 180,
    tolerance: 50,
  };
  const x = twoError(s, goal, q, p, { turn: 30, outlet: 0, connector: 0 });
  expect(Math.abs(x.position!.turn)).toBeCloseTo(180, 8);
  expect(Math.abs(x.direction!.turn)).toBeCloseTo(180, 8);
  expect(x.position!.miss).toBeCloseTo(miss({ ...p, turn: 180 }, goal), 10);
  expect(x.direction!.degrees).toBeCloseTo(45, 10);
});
it("encloses independent rotations throughout each cut box and attains the reported maximum", () => {
  let checks = 0;
  for (const angle of [22.5, 45] as const) {
    const job = { ...s, pose: { ...s.pose, angle } };
    const p = { ...pose, angle, turn: 68.187 };
    const x = twoError(job, r.point, { ...r, axis: replay(p).slice(3) }, p, {
      connector: 0.032,
      outlet: 0.091,
      turn: 14,
    });
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        for (let k = -70; k <= 70; k++) {
          const v = {
            ...p,
            gap: p.gap + i * 0.016,
            tail: p.tail + j * 0.0455,
            turn: p.turn + k / 5,
          };
          expect(miss(v, r.point)).toBeLessThanOrEqual(
            x.position!.miss + 1e-10,
          );
          checks++;
        }
    const w = x.position!;
    expect(
      miss(
        { ...p, turn: w.turn, tail: w.outlet - 0.75, gap: w.connector - 1.5 },
        r.point,
      ),
    ).toBeCloseTo(w.miss, 10);
  }
  expect(checks).toBe(7050);
});
it("keeps stock, direction, fall and actual holds binding", () => {
  const large = { ...r, tolerance: 10 };
  expect(twoError(s, r.point, { ...large, degrees: 0 }, pose, e).reason).toBe(
    "direction",
  );
  expect(
    twoError(s, r.point, { ...large, minimumFall: 2.15 }, pose, e).reason,
  ).toBe("fall");
  expect(twoError(s, r.point, { ...large, maxCut: 5.75 }, pose, e).reason).toBe(
    "outside stock",
  );
  const x = structuredClone(s);
  x.locks.pipe = "pin";
  expect(() => twoError(x, r.point, r, pose, e)).toThrow(/held/);
  expect(() => twoError(s, r.point, r, pose, { ...e, turn: -2 })).toThrow();
});
