import { it, expect } from "vitest";
import { jobFor, site } from "../../src/shower/layout";
import { ventRoutes } from "../../src/shower/routes";
import { witness, replay } from "../../src/shower/replay";
import { compare } from "../../src/shower/compare";

it("solves both sides without changing either stack endpoint, even by a rounding unit", () => {
  const job = jobFor("wider");
  for (const r of ventRoutes(job).routes) {
    const stack = witness(r.layout).pipes[9];
    const held = { start: stack.start, end: stack.end };
    const next = ventRoutes(job, 0.25, false, false, held);
    expect(next.routes).toHaveLength(2);
    expect(next.passing).toBe(2);
    expect(next.routes.map((v) => v.plan.side)).toEqual([-1, 1]);
    for (const { layout } of next.routes) {
      const file = JSON.parse(JSON.stringify(witness(layout)));
      expect(file.pipes[9]).toEqual(stack);
      expect(replay(job, file).ok).toBe(true);
      expect(compare(layout).recut.failed).toContain("held stack endpoints");
      file.pipes[9].start[1] += 1e-12;
      expect(replay(job, file).failed).toContain("held stack endpoints");
    }
  }
});
it("keeps the hold separate from the site and reports incompatible edits honestly", () => {
  const s = witness(ventRoutes(site()).routes[0].layout).pipes[9];
  const hold = { start: s.start, end: s.end };
  const original = ventRoutes(site(), 0.25, false, false, hold);
  expect(original.routes).toHaveLength(2);
  expect(original.passing).toBe(0);
  const job = jobFor("wider");
  expect(ventRoutes(job, 0.25, false, true, hold).passing).toBe(0);
  expect(ventRoutes(job, 0.26, false, false, hold).routes).toHaveLength(0);
  job.ventStackTerminal.x += 0.1;
  expect(ventRoutes(job, 0.25, false, false, hold).routes).toHaveLength(0);
});
