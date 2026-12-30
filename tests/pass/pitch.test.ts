import { expect, it } from "vitest";
import { directions, rollWindow } from "../../src/pass/pitch";
import { evaluate, exportStudy } from "../../src/pass/bypass";
import { demo } from "../../src/pass/receiver";

it("finds the disconnected grade options on the parallel feed", () => {
  const r = demo();
  for (const grade of [0.125, 0.25, 0.375, 0.5, 0.75, 1]) {
    r.section.grade = grade;
    const { threshold } = directions(r);
    for (const d of [
      0,
      0.00001,
      (threshold - grade) * 0.45,
      threshold - grade - 0.00001,
      threshold - grade,
      threshold - grade + 0.00001,
    ]) {
      const g = d === threshold - grade ? threshold : grade + d;
      const a = directions(r, { vary: "feed", inPerFt: g });
      expect(a.b.dot(a.v)).toBeCloseTo(Math.SQRT1_2, 12);
      expect(a.b.dot(a.u)).toBeCloseTo(Math.SQRT1_2, 12);
      expect(a.meetsGrade).toBe(d === 0 || g >= threshold);
      expect(a.diag >= grade - 1e-10).toBe(a.meetsGrade);
    }
  }
});
it("maintains the same main and both 45° angles when only the diagonal rolls", () => {
  const r = demo();
  const trial = (inPerFt: number) =>
    evaluate(r, "table", 0.5, "unknown", 0.75, 2.5, {
      vary: "diagonal",
      inPerFt,
    });
  const a = trial(0.25),
    b = trial(0.5);
  expect(a.body.state).toBe("below");
  expect(b.state).toBe("allowance");
  expect(a.trial.tilt).toBeCloseTo(b.trial.tilt, 12);
  expect(b.body.lower).toBeCloseTo(0.281660634, 7);
  expect(
    b.trial.q.pipes.upstream.a.distanceTo(a.trial.q.pipes.upstream.a),
  ).toBe(0);
  expect(
    b.trial.q.pipes.downstream.b.distanceTo(a.trial.q.pipes.downstream.b),
  ).toBe(0);
  const link = b.trial.q.pipes.diagonal;
  const run = link.b.clone().sub(link.a).normalize();
  expect(run.dot(b.trial.q.u)).toBeCloseTo(Math.SQRT1_2, 12);
  expect(run.dot(b.trial.q.v)).toBeCloseTo(Math.SQRT1_2, 12);
  expect((-12 * run.y) / Math.hypot(run.x, run.z)).toBeCloseTo(0.5, 10);
});
it("maps the ceiling and top envelope boundaries independently of wye placement", () => {
  const r = demo();
  for (const source of ["print", "table"] as const)
    for (const required of [0, 0.25, 0.5]) {
      const win = rollWindow(r, source, 0.75, required)!;
      for (const fraction of [0, 0.33, 0.9, 1]) {
        const profile = (pitch: number) =>
          evaluate(
            r,
            source,
            fraction,
            "unknown",
            0.75,
            2.5,
            { vary: "diagonal", inPerFt: pitch },
            required,
          );
        expect(profile(win.lo).body.lower).toBeCloseTo(0, 9);
        expect(profile(win.lo - 0.0001).body.lower).toBeLessThan(0);
        expect(profile(win.hi).body.headroom).toBeCloseTo(0.25, 10);
        expect(profile(win.hi + 0.0001).body.state).toBe("top");
        expect(profile((win.hi + win.lo) / 2).body.state).toBe("within");
      }
    }
  expect(rollWindow(r, "table", 0.75, 4)).toBeNull();
});
it("rejects a deceptive feed grade even when the trap now clears", () => {
  const r = demo();
  const trial = (inPerFt: number) =>
    evaluate(r, "table", 0.5, "unknown", 0.75, 2.5, { vary: "feed", inPerFt });
  const a = trial(0.375);
  expect(a.state).toBe("grade");
  expect(a.body.state).toBe("within");
  expect(a.trial.q.diag).toBeCloseTo(0.220930421, 8);
  expect(() => exportStudy(a)).toThrow();
  const t = trial(a.trial.q.threshold);
  expect(t.state).toBe("allowance");
  expect(t.trial.tilt).toBeCloseTo(2.1823269, 6);
  expect(t.trial.aperture.radialGap).toBeLessThan(a.trial.aperture.radialGap);
  expect(t.trial.q.terminalError).toBeLessThan(1e-8);
});
