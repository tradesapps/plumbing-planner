import { it, expect } from "vitest";
import { comparePins } from "../../src/pass/locked-replay";
import { surveyRun } from "../../src/pass/run-survey";
it("separates insufficient wall, physical-only and requested clearance in one fixed-height wall", () => {
  const s = comparePins("P03-4")[0].s;
  const [a, b, c] = [0, 1 / 32, 1 / 16].map((g) => surveyRun(s, g));
  expect([a.status, b.status, c.status]).toEqual([
    "excluded",
    "allowance",
    "pass",
  ]);
  expect(b.proof!.gap).toBeGreaterThan(0);
  expect(b.proof!.reserve).toBeLessThan(0);
  expect(c.proof!.reserve).toBeGreaterThan(0);
  expect(c.proof!.row.pins.drop).toEqual(s.locks.drop);
  expect(c.proof!.drift).toBeLessThan(1e-10);
  expect(c.proof!.row.over.extra).toBe(s.depth + 1 / 32);
});
it("identifies an allowance exclusion independent of the rear wall", () => {
  const s = comparePins("P02-2")[0].s;
  const t = surveyRun(s, 1 / 16);
  expect(t.full.blockedByVent).toBe(0);
  expect(t.shapeOnly).toBe(true);
  expect(t.status).toBe("allowance");
  const stopped = surveyRun(s, 1 / 16, 0);
  expect(stopped.status).toBe("unfinished");
  expect(stopped.shapeOnly).toBe(false);
});
