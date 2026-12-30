import { it, expect } from "vitest";
import { ventSurvey } from "../../src/pass/vent-survey";
it.each([true, false])(
  "keeps one preselected layout through ±1/64 readings with hold %s",
  (held) => {
    const q = ventSurvey(1.59375, 1 / 64, held);
    expect(q.baseline.status).toBe("blocked");
    expect(q.baseline.wall).toBeLessThan(0);
    expect(q.full.status).toBe("found");
    const best = q.best!;
    expect(best.t.over.extra).toBe(1.578125);
    expect(best.wall).toBeGreaterThan(0);
    expect(best.reserve).toBeGreaterThan(0);
    expect(best.t.q.row.fixed.start).toEqual(q.baseline.t.q.row.fixed.start);
    expect(best.t.over.pipes[2].a).not.toEqual(q.baseline.t.over.pipes[2].a);
    expect(best.t.q.row.posts.map((p) => p.p)).toEqual(
      q.baseline.t.q.row.posts.map((p) => p.p),
    );
    if (held)
      expect(best.t.q.row.fixed.end).toEqual(q.baseline.t.q.row.fixed.end);
  },
);
it("allows physical clearance and excludes the robust allowance with looser bore readings", () => {
  const q = ventSurvey(1.625, 1 / 32, false);
  expect(q.full.status).toBe("excluded");
  expect(q.physical.status).toBe("found");
  expect(q.best!.reserve).toBeLessThan(0);
  expect(q.best!.gap).toBeGreaterThan(0);
});
it("excludes one common layout without claiming all measured sites fail", () => {
  const q = ventSurvey(1.571, 1 / 64, false);
  expect(q.full.status).toBe("excluded");
  expect(q.physical.status).toBe("excluded");
  expect(q.baseline.t.status).toBe("conditional");
  expect(q.best).toBeNull();
});
it("does not promote low effort to an exclusion", () => {
  expect(ventSurvey(1.571, 1 / 64, false, 0).physical.status).toBe(
    "unfinished",
  );
  expect(() => ventSurvey(1.55, 1 / 16, true)).toThrow();
});
