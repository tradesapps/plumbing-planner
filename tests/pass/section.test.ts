import { describe, it, expect } from "vitest";
import { section, sectionPacket, seam } from "../../src/pass/section";
describe("Shower with fixed stops", () => {
  it("uses the same physical upright and six opening faces when recovering an allowance exception", () => {
    const a = section(3, false, false),
      b = section(3, true, false);
    expect(a.status).toBe("blocked");
    expect(a.marked).toBe(0);
    expect(b.row.cut).toBe(4.59375);
    expect(b.status).toBe("allowance");
    expect(b.row.posts.map((x) => x.pair.map((h) => h.center))).toEqual(
      a.row.posts.map((x) => x.pair.map((h) => h.center)),
    );
    expect(b.row.fixed.base.t.trial.lengths).toEqual(
      a.row.fixed.base.t.trial.lengths,
    );
    const p = sectionPacket(b);
    expect(p.upper.fixed).toEqual([
      p.extension.plumbStop,
      p.extension.terminal,
    ]);
    expect(p.section.join.exposed).toBeCloseTo(
      p.extension.upperCut - 1.374,
      12,
    );
    expect(p.section.join.highBottom).toBeGreaterThan(p.section.join.lowTop);
    expect(p.section.readingsAtOneThirtySecond).toEqual(["flips", "excluded"]);
    expect(() => sectionPacket(a)).toThrow();
  });
  it("rejects a moved socket, even if the cut number is unchanged", () => {
    const a = section(0, true, false),
      q = a.row.fixed;
    expect(() =>
      seam({ ...q, start: q.start.clone().setX(q.start.x + 0.0001) }, a.pin),
    ).toThrow();
    expect(() =>
      seam(q, { ...a.pin, start: q.start.clone().setY(24.751) }),
    ).toThrow();
  });
  it("overrides a clear upper route when the near end is closed", () => {
    const a = section(4, true, true);
    expect(a.row.fixed.status).toBe("conditional");
    expect(a.status).toBe("blocked");
    for (const p of a.crossing) {
      expect(p.z).toBeCloseTo(0, 12);
      expect(p.y).toBeGreaterThan(-9.25);
      expect(p.y).toBeLessThan(0);
    }
    expect(() => sectionPacket(a)).toThrow();
  });
  it("keeps the deck and stud allowances separate from solid interference", () => {
    expect(section(4, false, false).status).toBe("allowance");
    expect(section(4, true, false).status).toBe("conditional");
    expect(section(2, true, false).checks[0].status).toBe("excluded");
    expect(section(5, true, false).row.fixed.issues.join()).toMatch(
      /Branch bend/,
    );
  });
});
