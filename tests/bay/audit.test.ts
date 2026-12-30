import { it, expect } from "vitest";
import { audit, partitions, aperture } from "../../src/bay/audit";
import {
  sqrt,
  square,
  div,
  ray,
  real,
  unit,
  type I,
} from "../../src/bay/bounds";
import { search } from "../../src/bay/search";
import { slide } from "../../src/bay/slide";
import type { Job } from "../../src/bay/model";
import planted from "./planted.json";

const centered = (z: number, diameter = 2.625): Job => ({
  grade: 0.375,
  end: { x: 32, z: 0 },
  holes: [{ x: 16, z, diameter }],
});
function contains(b: I, n: number) {
  expect(Number(b.lo) / Number(unit)).toBeLessThanOrEqual(n);
  expect(Number(b.hi) / Number(unit)).toBeGreaterThanOrEqual(n);
}
it("rounds positive and negative arithmetic outward", () => {
  for (let i = -6; i <= 6; i++) {
    const n = i / 3;
    contains(real(n), n);
    contains(div(real(n), real(7)), n / 7);
    contains(sqrt(square(real(n))), Math.abs(n));
  }
  for (let i = -3; i <= 3; i++) {
    const r = ray(i);
    contains(r.x, Math.cos((i * Math.PI) / 8));
    contains(r.z, Math.sin((i * Math.PI) / 8));
  }
});
it("counts all ordered splits, including repeated crossings", () => {
  expect([...partitions(3, 0)]).toEqual([[[], [], []]]);
  expect([...partitions(3, 2)]).toHaveLength(12);
  const all = [...partitions(3, 6)].map((w) => JSON.stringify(w));
  expect(new Set(all).size).toBe(all.length);
});
it("uses actual lateral room, never the centered count as a global exclusion", () => {
  const job = centered(1 / 32),
    l = { elbows: 2 };
  expect(audit(job, l, "center").excluded).toBe(true);
  expect(audit(job, l, "allowance").open).toContainEqual([[], []]);
  expect(audit(centered(0.08), l, "allowance").excluded).toBe(true);
  expect(audit(centered(0.08), l, "pipe").excluded).toBe(false);
  expect(audit(centered(0.08, 2.375), l, "pipe").excluded).toBe(true);
});
it("does not rule out near contact or unfinished words", () => {
  const edge = centered(0.057844614107323215);
  const width = aperture(edge, edge.holes[0], "allowance")!;
  expect(width.lo).toBeLessThanOrEqual(0n);
  expect(audit(edge, { elbows: 0 }, "allowance").excluded).toBe(false);
  expect(
    audit(centered(15), { elbows: 6, budget: 3 }, "allowance"),
  ).toMatchObject({ complete: false, excluded: false, visited: 3 });
  expect(audit(centered(15), { elbows: 6 }, "allowance").excluded).toBe(true);
});
it("rejects no reconstruction on the original controls in any mode", () => {
  for (const { job } of Object.values(planted)) {
    const limit = { elbows: 6 };
    for (const mode of ["center", "pipe", "allowance"] as const) {
      const ref = audit(job, limit, mode);
      const paths =
        mode === "center"
          ? search(job, limit).plans
          : slide(job, limit, mode === "pipe" ? 0 : 0.125).plans;
      const keys = new Set(ref.open.map((g) => JSON.stringify(g)));
      expect(paths.every((p) => keys.has(JSON.stringify(p.groups)))).toBe(true);
      expect(ref.visited).toBe(
        ref.open.length + Object.values(ref.rejects).reduce((a, b) => a + b, 0),
      );
    }
  }
});
it("marks cases requiring nonforward or insufficiently graded travel as outside the family", () => {
  const job = { ...centered(3), grade: 0.25 };
  const r = audit(job, { elbows: 6 }, "allowance");
  expect(r.excluded).toBe(true);
  expect(r.rejects.grade).toBeGreaterThan(0);
});
