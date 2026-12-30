import { it, expect } from "vitest";
import {
  pin,
  choices,
  branch,
  assemble,
  holds,
  layouts,
  type Layout,
} from "../../src/paired/assembly";
import { checkAssembly, fixedBound, verifyCuts } from "../../src/paired/verify";
import {
  openPlan,
  unpack,
  pack,
  changePin,
  selectRow,
} from "../../src/paired/plan";
it("catches nominally valid branches whose wyes cannot share a main", () => {
  const { A, B, rows } = choices("fixed");
  for (const wall of [A, B]) expect(wall.filter((r) => r.ok)).toHaveLength(3);
  const both = rows.filter((r) => r.A.ok && r.B.ok);
  expect(both).toHaveLength(9);
  expect(both.every((r) => r.status === "overlap" && r.main.gap < -1.9)).toBe(
    true,
  );
  const q = fixedBound(24, 30);
  expect(q.excluded).toBe(true);
  expect(q.upperAlongMain).toBeLessThan(6.752);
  expect(fixedBound(24, 32).excluded).toBe(false);
});
it("bounds wye X independently for arbitrary grades, allowing a loose drop", () => {
  for (const side of ["A", "B"] as const) {
    for (let i = 0; i <= 24; i++) {
      const x = (side === "A" ? 20 : 26) + i / 4,
        grade = 0.25 + ((i * 13) % 25) / 96;
      const r = branch(side, { x, grade });
      const g = grade / 12,
        u = 16 * Math.sqrt(2305 / (2303 + 192 * g - 2303 * g * g));
      const W = (x - 5.375 * g + u * (1 + g * g)) / (1 + g / 48);
      expect(W).toBeCloseTo(r.model.centers.J.x, 10);
      expect(W - x).toBeGreaterThan(15.6);
      expect(W - x).toBeLessThan(16.1);
    }
  }
});
it("keeps one inlet, one connector and one outlet, all 15 actual cuts replay", () => {
  for (const key of Object.keys(layouts) as Layout[]) {
    const v = openPlan(key);
    expect(v.verified.length).toBe(
      { fixed: 0, flexible: 36, keepA: 3, reserve: 0 }[key],
    );
    expect(v.near.length).toBe(key === "reserve" ? 12 : 0);
    for (const row of [...v.verified, ...v.near]) {
      const q = checkAssembly(row);
      expect(Object.keys(row.cuts)).toHaveLength(15);
      expect(q.errors).toEqual(row.status === "reserve" ? ["B allowance"] : []);
      expect(q.gap).toBeCloseTo(row.main.separation - 8, 11);
      expect(q.gap).toBeGreaterThan(0);
      expect(q.residual).toBeLessThan(1e-10);
      expect(row.cross!.space).toBeGreaterThan(0.25);
      expect(row.cross!.profile).toBeGreaterThanOrEqual(0);
    }
  }
});
it("does not count an unseated or altered connector as evidence", () => {
  const r = assemble(
    branch("A", { x: 20, grade: 0.5 }),
    branch("B", { x: 32, grade: 0.375 }),
  );
  const c = structuredClone(r.cuts);
  c.bridge.a.x += 0.005;
  const replay = verifyCuts(
    { A: r.A.placement, B: r.B.placement, bDiameter: 2.625 },
    c,
  );
  expect(replay.errors).toContain("first outlet");
});
it("pins exact cut ends and changes the remaining choices", () => {
  const v = openPlan("flexible"),
    p = changePin(v, "A.drop");
  expect(p.verified.length).toBe(8);
  expect(p.verified.every((r) => holds(r, p.pins))).toBe(true);
  expect(() => openPlan("fixed", p.pins)).toThrow(/held/);
  const next = selectRow(p, p.verified[1]);
  expect(next.chosen.B.placement).not.toEqual(p.chosen.B.placement);
  expect(next.chosen.A.placement).toEqual(p.chosen.A.placement);
  const q = changePin(next, "bridge");
  expect(q.verified).toHaveLength(1);
  expect(() => pin(openPlan("fixed").chosen, "bridge")).toThrow();
  expect(changePin(q, "bridge").verified).toHaveLength(8);
});
it("round trips a held trial and rejects changed pins, claims and ends", () => {
  const p = changePin(openPlan("flexible"), "A.arm");
  const save = () => JSON.parse(JSON.stringify(pack(p)));
  expect(unpack(save()).verified).toHaveLength(15);
  const x = save();
  x.pins[0].a.x += 0.125;
  expect(() => unpack(x)).toThrow();
  const y = save();
  y.cuts.bridge.a.x += 0.03;
  expect(() => unpack(y)).toThrow();
  const z = save();
  z.status = "reserve";
  expect(() => unpack(z)).toThrow();
  expect(unpack(pack(openPlan("fixed"))).chosen.status).toBe("overlap");
});
