import { it, expect } from "vitest";
import {
  orders,
  parts,
  replayPair,
  solveDuo,
  type Move,
} from "../../src/triple/duo";
import { Vector3 as V } from "three";

const held: Move = { depth: 8.75, mode: "locked", side: 1, exposure: 0 };
const join = (id: string) => orders.find((t) => t.key === id)!;
it("counts all 27 possible matings and both 360 degree rolls", () => {
  const legal = parts.flatMap((a) =>
    parts.filter((b) => !a.tip || !b.tip).map((b) => [a, b]),
  );
  expect(legal).toHaveLength(27);
  const usable = legal.filter(
    ([a, b]) => a.angle + b.angle >= (Math.atan(48) * 180) / Math.PI,
  );
  expect(orders.map((r) => r.key).sort()).toEqual(
    usable.map(([a, b]) => a.n + "/" + b.n).sort(),
  );
  expect(orders).toHaveLength(12);
  expect(orders[0].side).toBeCloseTo(0.51780211326, 9);
  for (const r of orders) {
    expect(r.side).toBeGreaterThan(0.375 + 0.125);
    for (const side of [-1, 1] as const) {
      const k = solveDuo(r, { ...held, side });
      expect(k.screened).toBe(false);
      expect(k.replay.gap).toBeCloseTo(Math.abs(k.offset - 0.375), 10);
    }
  }
});
it("intersects two cones independently by constructing each turn about the local spin axis", () => {
  for (const r of orders)
    for (const mode of ["swing", "slide"] as const)
      for (const side of [-1, 1] as const)
        for (const exposure of [0.25, 0.625, 1.5]) {
          const k = solveDuo(r, { depth: 8.75, mode, side, exposure });
          expect(k.closes).toBe(true);
          expect(k.screened).toBe(true);
          expect(k.axes[1].dot(k.axes[2])).toBeCloseTo(
            Math.cos((r.b.angle * Math.PI) / 180),
            12,
          );
          expect(k.axes[1].dot(k.axes[0])).toBeCloseTo(
            Math.cos((r.a.angle * Math.PI) / 180),
            12,
          );
          expect(k.replay.gap).toBeLessThan(1e-10);
          expect(k.replay.disagreement).toBeLessThan(1e-10);
          expect(k.centers[0].distanceTo(k.centers[1])).toBeCloseTo(k.d, 12);
          expect(k.end.x).toBeCloseTo(
            mode === "swing" ? 36.375 : 36 + k.offset,
            12,
          );
          const back = replayPair(r, k.end, k.axes[2], k.cuts, [
            k.spins[0] + 360,
            k.spins[1] - 360,
          ]);
          expect(back.gap).toBeLessThan(1e-10);
        }
});
it("a small change of floor bearing can keep the terminal with the two 45s", () => {
  const r = join("321/323"),
    k = solveDuo(r, { ...held, mode: "swing" });
  expect(k.yaw).toBeCloseTo(-0.25569, 5);
  expect(k.cuts[1]).toBeNull();
  expect(k.cuts[0]).toBeCloseTo(8.0099, 4);
  expect(k.cuts[2]).toBeCloseTo(28.0252, 4);
  expect(k.screened).toBe(true);
  const unchanged = new V(0, -1, 48).normalize();
  expect(replayPair(r, k.end, unchanged, k.cuts, k.spins).gap).toBeGreaterThan(
    0.1,
  );
  expect(join("321/321").needed).toBeCloseTo(2.62527897276, 9);
});
it("distinguishes vertical depth from transverse alignment", () => {
  for (const mode of ["swing", "slide"] as const) {
    const rows = orders.map((o) => solveDuo(o, { ...held, depth: 5, mode }));
    expect(rows.every((k) => k.closes && !k.screened && k.deckGap < 0)).toBe(
      true,
    );
    const best = rows.sort((a, b) => b.deckGap - a.deckGap)[0];
    expect(best.r.key).toBe("319/323");
    expect(best.deckGap).toBeCloseTo(-0.055, 2);
    expect(solveDuo(best.r, { ...held, depth: 5.0625, mode }).screened).toBe(
      true,
    );
  }
});
