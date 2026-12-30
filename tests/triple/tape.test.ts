import { it, expect } from "vitest";
import { catalog } from "../../src/triple/catalog";
import { recut, rounded, onTape } from "../../src/triple/tape";
const rows = catalog();
const example = rows.find((k) => k.s.turns.join() === "60,45,45")!.best!;
it("checks the independently rounded trial against the endpoint and grade", () => {
  const check = rounded(example.s, example.build, 1 / 16, 1);
  expect(check.error).toBeCloseTo(0.09167955147, 9);
  expect(check.angle).toBeCloseTo(0.25965966, 7);
  expect(check.grade).toBeCloseTo(0.22612617786, 9);
  expect(check.passesFall).toBe(false);
  expect(check.agrees).toBe(false);
});
it("keeps the exact saw cuts while restoring both ends", () => {
  const result = onTape(example, 1 / 16);
  expect(result.plans).toHaveLength(2);
  for (const p of result.plans) {
    expect(p.build.cuts.slice(1, 3)).toEqual([2, 1.8125]);
    expect(p.check.error).toBeLessThan(1e-9);
    expect(p.check.grade).toBe(true);
    expect(p.check.direction).toBeLessThan(1e-9);
    expect(p.clearance.separate).toBe(true);
  }
  expect(
    result.plans[0].check.centers[1].distanceTo(
      result.plans[1].check.centers[1],
    ),
  ).toBeGreaterThan(3);
});
it("preserves the cases where a neighboring mark is not recovered", () => {
  const answers = rows.flatMap((k) => (k.best ? [onTape(k.best, 1 / 16)] : []));
  expect(answers).toHaveLength(15);
  expect(answers.every((k) => k.status === "recovered")).toBe(true);
  expect(answers.filter((k) => k.plans.length > 1)).toHaveLength(13);
  const coarse = rows.flatMap((k) => (k.best ? [onTape(k.best, 1 / 4)] : []));
  expect(coarse.filter((k) => k.status === "recovered")).toHaveLength(12);
});
it("separates short cuts from an unsuccessful sweep", () => {
  expect(recut(example.s, 2, 2).plans.length).toBe(1);
  expect(recut(example.s, 1.49, 2).status).toBe("short");
  expect(recut(example.s, 20, 20).status).toBe("unresolved");
});
