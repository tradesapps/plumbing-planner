import { describe, expect, it } from "vitest";
import planted from "./planted.json";
import { search, arrangements } from "../../src/bay/search";
import { replay } from "../../src/bay/replay";
import type { Job, Recipe } from "../../src/bay/model";

const { job, witness } = planted.return45;
describe("hidden drains", () => {
  for (const [name, { job, witness }] of Object.entries(planted)) {
    it(name + " control and fresh solution pass from cuts alone", () => {
      const ref = replay(job, witness as Recipe);
      expect(ref.error).toBeLessThan(1e-10);
      const res = search(job, { elbows: witness.turns.length });
      expect(res.uncertain).toBe(0);
      expect(res.complete).toBe(true);
      expect(res.plans.length).toBeGreaterThan(0);
      for (const plan of res.plans) {
        expect(plan.trace.runs).toHaveLength(plan.turns.length + 1);
        expect(plan.trace.error).toBeLessThan(1e-10);
        expect(plan.trace.crossings.every((c) => c.error < 1e-10)).toBe(true);
      }
    });
  }
  it("changing the count alone reverses the result", () => {
    expect(search(job, { elbows: 3 }).status).toBe("count-excluded");
    const { plans } = search(job, { elbows: 4 });
    expect(plans[0].cuts).not.toEqual(witness.cuts);
    expect(plans[0].cuts).toHaveLength(5);
    expect(plans[0].trace.crossings[0].run).toBe(2);
  });
  it("independently checks the stop lengths and station", () => {
    expect(() =>
      replay(job, {
        turns: witness.turns as Recipe["turns"],
        cuts: witness.cuts.map((n) => n + 0.001),
      }),
    ).toThrow(/missed/);
    expect(() =>
      replay({ ...job, holes: [{ ...job.holes[0], z: 5 }] }, witness as Recipe),
    ).toThrow(/center/);
  });
  it("separates wood and working allowance from arrangements", () => {
    expect(search(job, { elbows: 4 }).kind).toBe("clear");
    expect(search(planted.tight.job, { elbows: 4 }).kind).toBe("allowance");
    expect(search(planted.conflict.job, { elbows: 4 }).kind).toBe("wood");
  });
  it("does not exclude on partial elimination", () => {
    const limited = search(job, { elbows: 4, budget: 2 });
    expect(limited.status).toBe("incomplete");
    expect(limited.visited).toBe(2);
  });
  it("allows only straight through when any turn loses required pitch", () => {
    const level: Job = { ...job, grade: 0.25 };
    expect(search(level, { elbows: 6 }).status).toBe("unresolved");
    expect([...arrangements(0.25, 2, 4)]).toEqual([]);
  });
});
