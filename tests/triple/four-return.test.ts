import { it, expect } from "vitest";
import { fourth } from "../../src/triple/four-return";
import { testGap } from "../../src/triple/gap-limit";
import type { Challenge } from "../../src/triple/return-batch";
import cases from "./returns/B-inputs.json";

function trial(id: string): Challenge {
  const q = (cases as Challenge[]).find((q) => q.id === id)!;
  return { ...q, s: { ...q.s, source: "family" } };
}

it.each(["B26", "B29"])(
  "recovers %s with all three links long enough at unchanged terminals",
  (id) => {
    const q = trial(id);
    expect(testGap(q, 0).status).toBe("excluded");
    const before = structuredClone(q);
    const r = fourth(q, 0.25);
    expect(r.status).toBe("witness");
    expect(q).toEqual(before);
    const p = r.p!;
    expect(p.check.error).toBeLessThan(1e-9);
    expect(p.check.direction).toBeLessThan(1e-9);
    expect(p.s.end).toEqual(q.s.end);
    expect(p.check.grade).toBe(true);
    expect(p.check.centers).toHaveLength(4);
    expect(p.check.centers[1].x).toBeGreaterThanOrEqual(q.gate!.left);
    expect(p.check.centers[1].x).toBeLessThanOrEqual(q.gate!.right);
    expect(p.check.bay).toBeGreaterThan(0.077);
    expect(p.check.pairs.margin).toBeGreaterThan(0.22);
    expect(Math.min(...p.build.cuts.slice(1, 4))).toBeGreaterThanOrEqual(1.75);
  },
);
it("separates a short depth across any number from a capped discovery attempt", () => {
  const q = trial("B05");
  const d = fourth(q, 0.25);
  expect(d.status).toBe("depth");
  expect(d.probes).toBe(0);
  expect(d.bound.least.short).toBeCloseTo(0.02872311156, 8);
  expect(d.bound.rows).toHaveLength(9);
  expect(d.bound.rows.every((t) => t.short > 0)).toBe(true);
  expect(fourth(q, 0.1, 0).status).toBe("budget");
  expect(fourth(trial("B26"), 0.25, 0)).toMatchObject({
    status: "budget",
    probes: 0,
    p: null,
  });
  expect(() =>
    fourth({ ...q, s: { ...q.s, source: "print" } }, 0.25),
  ).toThrow();
});
it("rejects changing a site to spend less depth without a new calculation", () => {
  const q = trial("B05");
  for (const move of [0.0287, 0.0288]) {
    const changed = {
      ...q,
      s: { ...q.s, end: { ...q.s.end, y: q.s.end.y - move } },
    };
    expect(fourth(changed, 0.25, 0).status).toBe(
      move < 0.028723 ? "depth" : "budget",
    );
  }
});
