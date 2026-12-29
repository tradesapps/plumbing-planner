import { it, expect } from "vitest";
import { recutOptions, recutAt } from "../src/reach/recut";
import { gridExample, measuredFirst } from "../src/reach/grid-example";
import { apply, read } from "../src/reach/session";
import { replay } from "./reach/reference";

it("recovers the same two recuts as a separate enumeration including simultaneous errors", () => {
  const s = measuredFirst(gridExample(), 18),
    t = replay(gridExample().pose);
  const list = recutOptions(s);
  expect(list.tested).toBe(5640);
  const checked = [];
  for (let n = 71; n >= 25; n--)
    for (let k = -60; k < 60; k++) {
      let pass = true;
      const cut = n / 16,
        turn = k * 3;
      for (const g of [-1 / 32, 0, 1 / 32])
        for (let i = -5; i <= 5; i++) {
          if (!pass) break;
          const [x, y, z, u, v, w] = replay({
            ...s.pose,
            gap: cut - 1.5 + g,
            turn: turn + i / 10,
          });
          pass =
            Math.hypot(x - t[0], y - t[1], z - t[2]) <= 1.2 &&
            u * t[3] + v * t[4] + w * t[5] >= Math.cos(Math.PI / 9) &&
            (-12 * w) / Math.hypot(u, v) >= 0.25;
        }
      if (pass) checked.push({ cut, turn, inches: -k / 16 });
    }
  expect(list.choices).toEqual(checked);
  expect(checked).toEqual([
    { cut: 4.25, turn: -39, inches: 13 / 16 },
    { cut: 4.1875, turn: -39, inches: 13 / 16 },
  ]);
  const next = read(JSON.stringify(recutAt(s, list, 0)));
  expect(next.pose).toEqual({ ...s.pose, turn: -39, gap: 2.75 });
  expect(next.locks.first).toBe("installed");
  expect(next.outlet).toEqual(s.outlet);
  expect(recutOptions(next).choices.map((c) => c.cut)).toEqual([4.1875]);
  expect(() => recutAt(next, list, 1)).toThrow();
  expect(() =>
    recutOptions(apply(s, { type: "lock", part: "pipe", state: "installed" })),
  ).toThrow();
});
it("distinguishes a continuous fit off the grid from fixed grade failure", () => {
  for (const [angle, reason] of [
    [18.25, "verified"],
    [100, "grade"],
  ] as const) {
    const r = recutOptions(measuredFirst(gridExample(), angle));
    expect(r.continuous).toBe(reason);
    expect(r.choices).toHaveLength(0);
  }
});
it("recovers a very narrow off-grid choice without rounding the saved cut or suggesting a failed tick", () => {
  const s = measuredFirst(gridExample(), 18.25);
  const list = recutOptions(s);
  const fine = list.fine!;
  expect(fine.span[1] - fine.span[0]).toBeCloseTo(0.0030435659, 9);
  expect(fine.rounded).toMatchObject({
    cut: 4.25,
    turn: -42,
    reason: "direction",
  });
  const saved = read(JSON.stringify(recutAt(s, list, 0)));
  expect(saved.pose.gap).toBeCloseTo(2.7188239238357954, 12);
  expect(saved.pose.turn).toBeCloseTo(-40.68258879992144, 11);
  expect(saved.locks.first).toBe("installed");
  expect(saved.outlet).toEqual(s.outlet);
  const target = replay(gridExample().pose);
  const angle = (a: number[]) =>
    (Math.acos(a[3] * target[3] + a[4] * target[4] + a[5] * target[5]) * 180) /
    Math.PI;
  const rounded = replay({ ...saved.pose, gap: 2.75, turn: -42 });
  expect(angle(rounded)).toBeCloseTo(fine.rounded.degrees, 9);
  expect(angle(rounded)).toBeGreaterThan(20);
  for (const delta of [-1 / 32, 0, 1 / 32])
    for (const error of [-0.5, 0, 0.5]) {
      const p = replay({
        ...saved.pose,
        gap: saved.pose.gap + delta,
        turn: saved.pose.turn + error,
      });
      expect(angle(p)).toBeLessThan(20);
      expect(
        Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2]),
      ).toBeLessThan(1.2);
    }
  expect(() => recutAt(saved, list, 0)).toThrow();
});
