import { it, expect } from "vitest";
import { demo } from "../../src/pass/receiver";
import { shortest, support, type Portal } from "../../src/pass/rope";
import { endTest, endTable } from "../../src/pass/ends";
import { unit } from "../../src/bay/bounds";

const r = demo(),
  start = { z: 30, depth: 4, reach: 7.56 };
it("checks all 64 crossing words while keeping an incomplete budget visibly open", () => {
  const all = endTable(r, start);
  expect(all.results.length).toBe(64);
  expect(all.open.map((a) => a.word)).toEqual(["FFF"]);
  expect(endTable(r, { ...start, depth: 4.5 }).closed).toBe(true);
  expect(endTable(r, { ...start, depth: 2 }).open.map((a) => a.word)).toEqual([
    "NNN",
    "NNF",
    "NFF",
    "FFF",
  ]);
  const cut = endTable(r, start, 2);
  expect(cut.remaining).toBe(62);
  expect(cut.closed).toBe(false);
  expect(endTable(r, start, 0).closed).toBe(false);
  expect(endTable(r, { ...start, reach: 0 }).closed).toBe(false);
});
it("makes the starting disk explicit and keeps bores downstream of the trap", () => {
  const a = endTest(r, start, "NNN"),
    b = endTest(r, start, "FFF");
  expect(a.full.length).toBeCloseTo(
    Math.hypot(6, 30) + 32 + Math.hypot(6, 216) - 7.56,
    8,
  );
  expect(b.full.length).toBeCloseTo(
    Math.hypot(6, 114) + Math.hypot(38, 72) - 7.56,
    8,
  );
  expect(b.depthCeiling).toBeCloseTo(4.33311843, 7);
  expect(a.worst.shortage).toBeGreaterThan(1);
  expect(endTest(r, start, "NUB").excluded).toBe(true);
  expect(endTest(r, start, "BBB").worst.from).toBe("J1");
  expect(() => endTest(r, start, "FF")).toThrow();
});
it("never overstates a distance when the path search gets a slope wrong", () => {
  for (let k = 0; k < 100; k++) {
    const z = [4, k * 0.1, -3, 0, 8 - k * 0.01];
    const rows = z.map((n, i) => ({
      x: i * 6,
      lo: i === 1 ? -Infinity : n,
      hi: i === 2 ? Infinity : n,
    }));
    const length = z
      .slice(1)
      .reduce((v, h, i) => v + Math.hypot(6, h - z[i]), 0);
    const slopes = rows.slice(1).map((_, j) => Math.sin(j * k));
    expect(Number(support(rows, slopes).lo) / Number(unit)).toBeLessThanOrEqual(
      length,
    );
    expect(shortest(rows).minimum).toBeLessThanOrEqual(length);
  }
});
it("matches a separate finite enumeration of all active boundary points", () => {
  // For these integer examples all slope changes in the shortest path
  // occur at fixed endpoints or active bounds. Test all choices of bends.
  for (let k = 0; k < 100; k++) {
    const q: Portal[] = [
      { x: 0, lo: 6, hi: 6 },
      ...Array.from({ length: 4 }, (_, i) => ({
        x: 4 + i * 4,
        lo: ((k * (i + 2)) % 13) - 8,
        hi: ((k * (i + 4)) % 17) + 5,
      })),
      { x: 23, lo: -5, hi: -5 },
    ];
    function walk(i: number, z: number): number {
      if (i === q.length - 1) return 0;
      let best = Infinity;
      for (let j = i + 1; j < q.length; j++)
        for (const v of new Set([q[j].lo, q[j].hi])) {
          const dx = q[j].x - q[i].x;
          if (
            q.slice(i + 1, j).some((h) => {
              const w = z + ((v - z) * (h.x - q[i].x)) / dx;
              return w < h.lo - 1e-10 || w > h.hi + 1e-10;
            })
          )
            continue;
          best = Math.min(best, Math.hypot(dx, v - z) + walk(j, v));
        }
      return best;
    }
    expect(shortest(q).minimum).toBeCloseTo(walk(0, 6), 8);
  }
});
