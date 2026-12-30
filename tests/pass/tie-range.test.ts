import { it, expect } from "vitest";
import { headerSite, headPacket, head } from "../../src/pass/head";
import { direct } from "../../src/pass/direct";
import { tieRange, type Range } from "../../src/pass/tie-range";
const base = direct(headerSite().site, "inclined", "table", 1, 2.625);
const hub: Range = { part: "321", reserve: 0, depth: [1.5, 2] };
it("provides a concrete off-grid witness only for print hubs below the preset minimum", () => {
  const p = tieRange(base, { ...hub, source: "print" });
  expect(p.status).toBe("witness");
  const h = p.witness!,
    t = h.fitting!;
  const row = headPacket(h);
  expect(t.cut).toBeLessThan(1.5);
  expect(t.cut).toBeGreaterThanOrEqual(1.374);
  expect(t.barrel).toBeLessThan(0.005);
  expect(row.settings.source).toBe("table");
  expect(row.upper.source).toBe("print");
  expect(row.upper.fixed).toEqual([base.t.seat, base.t.end]);
  expect(tieRange(base, { ...hub, source: "print", minimum: 1.5 }).status).toBe(
    "excluded",
  );
  expect(tieRange(base, hub).status).toBe("excluded");
});
it("does not infer an exclusion from an interrupted scan", () => {
  for (const limit of [0, 1, 4]) {
    const q = tieRange(base, { ...hub, limit });
    expect(q.status).toBe("unresolved");
    expect(q.checked).toBe(limit);
    expect(q.open).toBeGreaterThan(0);
  }
});
it("bounds both hands at both ends, across the full cut ranges", () => {
  for (const part of ["321", "323"] as const)
    for (const source of ["table", "print"] as const) {
      for (const request of [
        { depth: [1.75, 1.75] as [number, number], reserve: 0 },
        { depth: hub.depth, reserve: 1 / 16 },
      ]) {
        const q = tieRange(base, { ...request, source, part });
        expect(q.status).toBe("excluded");
        expect(q.open).toEqual(0);
        expect(q.checked).toBe(
          2 * Object.values(q.rejected).reduce((a, b) => a + b, 0) - 4,
        );
      }
      const q = tieRange(base, {
        ...hub,
        minimum: 1.5,
        source,
        part,
        reserve: 1 / 32,
      });
      expect(q.status).toBe(part === "323" ? "witness" : "excluded");
    }
});
it("keeps planted depths even if the interval does not split at that location", () => {
  let observed = 0;
  for (const z of [1.502, 1.5131, 1.522, 1.531, 1.55, 1.97, 1.982, 1.999])
    for (const hand of [1, -1] as const) {
      const p = head(base, z, -1, 2.87, 2.125, true, {
        hand,
        part: "323",
        cut: 0,
      });
      if (p.status !== "conditional") continue;
      observed++;
      const r = tieRange(base, { ...hub, part: "323", depth: [z, z] });
      expect(r.status).not.toBe("excluded");
    }
  expect(observed).toBeGreaterThan(4);
});
