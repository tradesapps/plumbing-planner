import { describe, it, expect } from "vitest";
import { control, catalog } from "../../src/triple/catalog";
import { reconstruct } from "../../src/triple/check";
import { separation } from "../../src/triple/interference";
import { audit45 } from "../../src/triple/audit";
import { assess, basic } from "../../src/stack/choices";
import { grid, baseline } from "../../src/landing/join";

describe("Stack 36 and a genuinely fixed graded end", () => {
  const rows = catalog();
  const find = (name: string) => rows.find((k) => k.s.turns.join() === name)!;
  it("recovers the fixed route with the same upper branches", () => {
    const wall = assess(basic, 36);
    const r = find("60,45,45").best!;
    expect(wall.status).toBe("nominal");
    expect(wall.c.cuts.bottom.a.toArray()).toEqual(r.check.starts[0].toArray());
    expect(r.build.cuts[0]).toBeCloseTo(5.72563, 5);
    expect(r.check.ends[3].toArray()[1]).toBeCloseTo(-8.75, 10);
    expect(r.clearance.margin).toBeGreaterThan(0.28);
    expect(r.check.margin).toBeGreaterThan(0.28);
    expect(grid(baseline(control.end))[2].status).toBe("connector");
    expect(audit45(control.end, 36).status).toBe("excluded");
  });
  it("checks all ordered sequences without treating a sample miss as empty", () => {
    expect(rows.length).toEqual(27);
    expect(rows.filter((k) => k.best)).toHaveLength(15);
    expect(rows.reduce((a, k) => a + k.replayed, 0)).toBe(374);
    expect(rows.reduce((a, k) => a + k.passes.length, 0)).toBe(313);
    expect(find("45,45,45").best).toBeUndefined();
    expect(find("45,22.5,45").replayed).toBeGreaterThan(0);
    expect(find("45,22.5,45").best).toBeUndefined();
    for (const r of rows)
      for (const b of r.passes) {
        expect(b.check.error).toBeLessThan(1e-9);
        expect(b.check.direction).toBeLessThan(1e-9);
        expect(b.check.grade && b.clearance.separate).toBe(true);
      }
  });
  it("does not transfer an old 324 cut list to the other setback", () => {
    const r = find("45,22.5,22.5").best!;
    const q = reconstruct({ ...r.s, source: "revit324" }, r.build);
    expect(q.agrees).toBe(false);
    expect(q.error).toBeGreaterThan(0.64);
    const other = catalog({ ...control, source: "revit324" }, [45, 22.5]);
    expect(
      other.find((x) => x.s.turns.join() === "45,22.5,22.5")?.best?.check
        .agrees,
    ).toBe(true);
  });
  it("detects angle and length corruption and close profiles", () => {
    const r = find("60,45,45").best!;
    const rounded = reconstruct(r.s, {
      ...r.build,
      rolls: r.build.rolls.map((v) => Math.round(v)),
    });
    expect(rounded.agrees).toBe(false);
    const cuts = r.build.cuts.slice();
    cuts[1] -= 0.8;
    const miss = reconstruct(r.s, { ...r.build, cuts });
    expect(miss.error).toBeCloseTo(0.8, 9);
    expect(separation(miss).separate).toBe(false);
  });
});
