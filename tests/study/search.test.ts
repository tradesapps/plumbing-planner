import { expect, it } from "vitest";
import { build, sites, stationRange, minGrade } from "../../src/study/site";
import { gradeWindow, survey, inspect, lock } from "../../src/study/search";
import { exclude, verify } from "../../src/study/proof";
import { replay } from "../../src/study/replay";

it("refutes a four-grade negative with the same material, endpoints and openings", () => {
  const m = survey(sites.narrow);
  expect(m.baseline.map((r) => r.status)).toEqual([
    "fall",
    "reserve",
    "reserve",
    "reserve",
  ]);
  expect(m.window!.hi).toBeCloseTo(0.36709593, 8);
  expect(m.window!.lo).toBeCloseTo(0.35361696, 8);
  const q = inspect(sites.narrow, 0.36, 24);
  expect(q.check.ok).toBe(true);
  expect(q.margin).toBeCloseTo(0.0006876265, 10);
  expect(q.check.maxResidual).toBeLessThan(1e-10);
  expect(q.fall).toBeCloseTo(0.254511869, 8);
  expect(m.best?.fall).toBeGreaterThan(0.250001);
  expect(m.answer).toBe("found");
  expect(m.proof).toBeNull();
  for (const c of m.candidates) expect(c.check.ok).toBe(true);
});
it("handles a stepped opening without moving either bore", () => {
  const r = survey(sites.eccentric);
  expect(r.answer).toBe("found");
  const m = r.best!;
  expect(m.model.job.site.openings[0].center.x).toBe(24);
  expect(m.model.job.site.openings[1].center.x).toBe(23.945);
  expect(m.station).toBeCloseTo(23.9725, 10);
  expect(inspect(sites.eccentric, 0.36, 24).status).toBe("reserve");
});
it("separates an allowance near miss from a physical obstruction and a hard direction", () => {
  const m = survey(sites.existing);
  expect(m.answer).toBe("allowance-only");
  expect(m.near[0].air).toBeGreaterThan(0);
  expect(m.near[0].margin).toBeLessThan(0);
  expect(m.near.every((n) => n.check.errors.join() === "allowance")).toBe(true);
  for (const s of [sites.shallow, sites.plumb]) {
    const r = survey(s);
    expect(r.answer).toBe("excluded");
    expect(r.near).toHaveLength(0);
    expect(verify(s, r.proof!)).toBe(true);
  }
});
it("verifies full-domain exclusion even near the analytic threshold, rejecting edited bands", () => {
  const s = { ...sites.narrow, diameter: 2.567388 };
  const p = exclude(s)!;
  expect(verify(s, p)).toBe(true);
  expect(p.cover.length).toBeGreaterThan(5);
  expect(verify(s, { ...p, cover: p.cover.slice(1) })).toBe(false);
  expect(verify(s, { ...p, cover: [...p.cover].reverse() })).toBe(false);
  expect(verify(s, { ...p, scope: "physical" })).toBe(false);
  expect(verify({ ...s, diameter: 2.567389 }, p)).toBe(false);
  expect(survey({ ...s, diameter: 2.567389 }).answer).toBe("found");
  expect(verify(s, { ...p, cover: p.cover.concat(p.cover) })).toBe(false);
});
it("leaves an untested or unsupported layout open", () => {
  const r = survey(sites.narrow, 0);
  expect(r.answer).toBe("cutoff");
  expect(r.samples).toHaveLength(0);
  const missed = survey({ ...sites.wider, center: 20 }, 1);
  expect(missed.samples).toHaveLength(1);
  expect(missed.cutoff).toBe(true);
  expect(() => survey({ ...sites.existing, offset: NaN })).toThrow();
  expect(() => exclude({ ...sites.narrow, diameter: 2.5673884 })).toThrow();
});
it("never moves pins or calls their loss a global obstruction", () => {
  const r = inspect(sites.wider, 0.4, 24);
  const pins = lock(r, ["arm", "branch"]);
  const hits = survey(sites.wider, 64, pins);
  expect(hits.best!.grade).toBe(0.4);
  const miss = survey({ ...sites.wider, center: 22 }, 64, pins);
  expect(miss.answer).toBe("unresolved");
  expect(miss.proof).toBeNull();
  expect(miss.candidates.length).toBe(0);
});
it("checks joints, fixed endpoints and real cuts independently", () => {
  const r = build(sites.narrow, 0.36, 24);
  const p = structuredClone(r.pipe);
  p.tail.z.y += 0.005;
  p.branch.a.z -= 0.125;
  const a = replay(sites.narrow, p);
  expect(a.errors).toContain("main end");
  expect(a.errors).toContain("sweep");
});
it("accounts for offsets where added slope helps before it hurts", () => {
  const s = { ...sites.wider, offset: 0.09375 };
  const w = gradeWindow(s)!;
  expect(w.hi).toBe(0.5);
  for (const g of [minGrade, 0.36, 0.4375, 0.5]) {
    const q = stationRange(s, g);
    expect(inspect(s, g, q.mid).margin).toBeCloseTo((q.hi - q.lo) / 2, 9);
  }
});

import { audit, record } from "../../src/study/record";
it("checks exported cut ends even on a diagnostic probe and an unselected fit", () => {
  const s = survey(sites.narrow);
  for (const c of [s.best!, s.baseline[1]]) {
    const x = JSON.parse(JSON.stringify(record(s, c)));
    expect(audit(x).selected).toBe(c.status);
    x.selected.ends.arm.a.x += 0.0002;
    expect(() => audit(x)).toThrow(/Changed pipe/);
  }
  const b = survey(sites.existing),
    y = record(b, b.best!);
  expect(audit(y).proof).toBe("reserve");
  y.proof!.cover.pop();
  expect(() => audit(y)).toThrow(/Unverified/);
});
