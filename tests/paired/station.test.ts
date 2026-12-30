import { it, expect } from "vitest";
import { assemble, branch } from "../../src/paired/assembly";
import { checkAssembly } from "../../src/paired/verify";
import { findPair } from "../../src/paired/search";

const site = {
  A: { x: 25, diameter: 2.75 },
  B: { x: 26.71875, diameter: 2.75 },
};
function place(motion: number) {
  return assemble(
    branch("A", { x: 25 - motion, grade: 0.5 }, 2.75, false, 3.1875, 25),
    branch(
      "B",
      { x: 26.71875 + motion, grade: 0.375 },
      2.75,
      false,
      0,
      26.71875,
    ),
  );
}

it("moves the two drops in opposite directions without moving any opening", () => {
  const fixed = place(0),
    moved = place(1 / 32);
  expect(findPair(site, 200).answer).toBe("menu-miss");
  expect(fixed.main.gap).toBeCloseTo(-0.044320589916, 10);
  expect(moved.main.gap).toBeCloseTo(0.018145526664, 10);
  expect(moved.status).toBe("fit");
  for (const s of ["A", "B"] as const) {
    expect(moved[s].model.job.site.openings).toEqual(
      fixed[s].model.job.site.openings,
    );
    expect(moved[s].model.job.site.members).toEqual(
      fixed[s].model.job.site.members,
    );
  }
  const check = checkAssembly(moved);
  expect(check.ok).toBe(true);
  expect(check.walls[0].reserve[0]).toBeCloseTo(0.0457904011, 9);
  expect(check.walls[1].reserve[0]).toBeCloseTo(0.0579835474, 9);
});
it("checks against the real openings even when the pipe misses", () => {
  const amber = place(0.1),
    red = place(0.18);
  expect(amber.status).toBe("reserve");
  expect(checkAssembly(amber).errors).toEqual(["A allowance", "B allowance"]);
  expect(red.status).toBe("branch");
  expect(checkAssembly(red).errors).toContain("A collision");
});
