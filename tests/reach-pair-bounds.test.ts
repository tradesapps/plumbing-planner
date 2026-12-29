import { expect, it } from "vitest";
import { boundRolls } from "../src/reach/pair-bounds";
import { pairMap, pairAt } from "../src/reach/pair-map";
import { fresh } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay, witnesses } from "./reach/reference";
function fixture(i = 8, shift = 0.04) {
  const w = {
    ...witnesses[i],
    roll: -18.97515448368597,
    turn: 91.21949755184448,
  };
  const s = fresh();
  s.pose = {
    ...w,
    angle: w.angle as 45 | 22.5,
    lead: w.trap === null ? null : 1,
    tail: 4,
    roll: 0,
    turn: 0,
  };
  const e = replay(w);
  const t = targetFrom(
    e.map((v, j) => (j < 3 ? v + 4 * e[j + 3] + (j === 2 ? shift : 0) : v)),
  );
  function fits(roll: number, turn: number, pos: number, dir: number) {
    const v = replay({ ...w, roll, turn });
    const point = Math.hypot(
      ...[0, 1, 2].map((j) => v[j] + 4 * v[j + 3] - t.point.getComponent(j)),
    );
    const axis = Math.hypot(
      ...[0, 1, 2].map((j) => v[j + 3] - t.axis.getComponent(j)),
    );
    return (
      point <= pos + 1e-10 &&
      axis <= 2 * Math.sin((dir * Math.PI) / 360) + 1e-10
    );
  }
  return { s, t, w, fits };
}
for (const i of [0, 4, 8, 9])
  it("finds a narrow approximate pair without a grid witness " + i, () => {
    const { s, t, fits } = fixture(i);
    const pos = 0.045,
      dir = 0.4;
    expect(pairMap(s, t, pos, dir, 15).rows).toHaveLength(0);
    const r = boundRolls(s, t, pos, dir);
    expect(r.widths.covered).toBeGreaterThan(0);
    expect(r.widths.excluded).toBeGreaterThan(350);
    expect(r.widths.unresolved).toBeLessThan(0.1);
    expect(fits(r.candidate!.roll, r.candidate!.turn, pos, dir)).toBe(true);
    let last = -180;
    for (const b of r.bands) {
      const [a, z] = b.span;
      expect(a).toBe(last);
      last = z;
      for (const x of [a, (a + z) / 2, z]) {
        if (b.state === "covered") expect(fits(x, b.turn, pos, dir)).toBe(true);
        if (b.state === "excluded") {
          expect(pairAt(s, t, x, pos, dir).choices).toHaveLength(0);
          for (const d of [-0.15, -0.01, 0, 0.01, 0.15])
            expect(fits(x, 91.21949755184448 + d, pos, dir)).toBe(false);
        }
      }
    }
    expect(last).toBe(180);
  });
it("keeps pending degrees even before any work and retains a zero-width solution", () => {
  const { s, t, w } = fixture(8, 0);
  for (const n of [0, 1, 5, 32, 1024]) {
    const r = boundRolls(s, t, 0, 0, n);
    expect(r.candidate?.roll).toBeCloseTo(w.roll, 9);
    expect(r.widths.covered).toBe(0);
    expect(r.widths.excluded + r.widths.unresolved).toBe(360);
    expect(r.tested).toBeLessThanOrEqual(n);
    expect(
      r.bands.find((b) => b.span[0] <= w.roll && b.span[1] >= w.roll)?.state,
    ).toBe("unresolved");
    if (n === 0) expect(r.pending).toBe(1);
  }
  expect(() => boundRolls(s, t, 1, 1, -1)).toThrow();
  expect(() => boundRolls(s, t, 1, 1, 5, 0)).toThrow();
});
it("never releases an installed prefix and can cover an entire rotation", () => {
  const { s, t, w } = fixture();
  expect(boundRolls(s, t, 100, 180).widths.covered).toBe(360);
  s.locks.pipe = "installed";
  expect(boundRolls(s, t).bands).toEqual([]);
  expect(boundRolls(s, t).candidate).toBeUndefined();
  s.pose.roll = w.roll;
  expect(boundRolls(s, t).candidate?.roll).toBe(w.roll);
  s.locks.last = "pin";
  expect(boundRolls(s, t).candidate).toBeUndefined();
});
