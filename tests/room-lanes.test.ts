import { expect, it } from "vitest";
import {
  separatingJoists,
  reserve,
  phases,
  pinLine,
} from "../src/forecast/lanes";
it("finds continuous, disconnected and tangent-only sets", () => {
  const a = { name: "a", x: 4, radius: 1.25 },
    b = { ...a, x: 12 };
  expect(phases([a, b])).toEqual([
    [0, 2],
    [6, 10],
    [14, 16],
  ]);
  expect(
    phases([
      { ...a, radius: 3.25 },
      { ...b, radius: 3.25 },
    ]),
  ).toEqual([
    [0, 0],
    [8, 8],
    [16, 16],
  ]);
  expect(phases([{ ...a, radius: 8 }])).toEqual([]);
  expect(reserve({ ...a, x: -12 }, 1)).toEqual({ nearest: -15, margin: 1 });
});
it("agrees with an explicit grid of joists", () => {
  for (let i = 0; i < 24; i++) {
    const ls = [
      { name: "L", x: -4 + i / 8, radius: 1.5 },
      { name: "R", x: 36 + i / 2, radius: 2.25 },
    ];
    const ranges = phases(ls);
    for (let j = 0; j <= 512; j++) {
      const p = j / 32;
      const expected = ls.every((l) =>
        [-2, -1, 0, 1, 2, 3, 4].every(
          (n) => Math.abs(p + 16 * n - l.x) >= 0.75 + l.radius,
        ),
      );
      if (expected !== ranges.some(([a, b]) => a <= p && p <= b))
        throw Error(JSON.stringify({ i, p }));
    }
  }
});
it("checks every pinned straight, including a reversed plan direction", () => {
  const a = { part: "in", x: 8, y: 5, z: 24 },
    b = { ...a, y: 4.75, z: 12 },
    c = { ...b, z: 0, y: 4.5 };
  expect(pinLine("back", [a, b, c]).legs[1].slope).toBe(0.25);
  expect(() => pinLine("back", [a, { ...b, y: 3 }, c])).toThrow(/section 2/);
});
it("counts only strict separating planes, independent of travel direction", () => {
  expect(separatingJoists(-7, 40, 0)).toBe(3);
  expect(separatingJoists(40, -7, 0)).toBe(3);
  expect(separatingJoists(0, 32, 0)).toBe(1);
  expect(separatingJoists(3, 3, 3)).toBe(0);
});
