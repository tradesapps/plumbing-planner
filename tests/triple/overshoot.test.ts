import { it, expect } from "vitest";
import {
  straightOnly,
  evaluateWindow,
  wallCase as w,
  trace,
} from "../../src/triple/overshoot";
import { checkFamily } from "../../src/triple/audit";
import frozen from "./coverage.json";
import { type Set3 } from "../../src/triple/mixed";
import { reconstruct } from "../../src/triple/check";

it("excludes the continuum of offsets through .2299 when both runs must avoid reversal", () => {
  const all = straightOnly(0.2299, 8.75, "all");
  expect(all.length).toBe(27);
  expect(all.every((k) => k.status === "excluded")).toBe(true);
  expect(
    straightOnly(0.2759, 8.75, "all", true).every(
      (k) => k.status === "excluded",
    ),
  ).toBe(true);
  expect(
    straightOnly(0.375, 8.75, "all").some((k) => k.status !== "excluded"),
  ).toBe(true);
});
it("recovers an overshoot and return without moving either line", () => {
  const none = evaluateWindow({ ...w, room: 0 });
  expect(none.excluded).toBe(27);
  expect(evaluateWindow({ ...w, room: 0.074 }).excluded).toBe(27);
  const full = evaluateWindow(w);
  expect(full.plans.length).toBe(2);
  expect(full.excluded).toBe(25);
  expect(full.open + full.budget).toBe(0);
  const t = full.plans.map(trace);
  expect(t.some((a) => a.mid < 0) && t.some((a) => a.mid > w.offset)).toBe(
    true,
  );
  for (const p of full.plans) {
    const m = trace(p);
    expect(p.check.error).toBeLessThan(1e-9);
    expect(m.outside).toBeGreaterThan(0.0995);
    expect(m.outside).toBeLessThan(w.room);
    expect(m.total).toBeCloseTo(w.offset + 2 * m.outside, 10);
    expect(p.s.end.x).toBe(36.125);
    expect(p.s.end.y).toBe(-8.75);
  }
  expect(evaluateWindow({ ...w, offset: 0.375, room: 0 }).plans.length).toBe(2);
});
it("separates the envelope assumption from a dimension-only proof", () => {
  const rows = evaluateWindow({ ...w, room: 0.0995 });
  expect(rows.open).toBe(2);
  for (const { turns } of rows.rows)
    expect(
      checkFamily(
        turns,
        "print",
        { x: 36.125, y: -8.75, z: 32, grade: 0.25 },
        36,
        36,
        10000,
        24,
        { left: 35.9005, right: 36.2245, shell: true },
      ).status,
    ).toBe("excluded");
  const trial = evaluateWindow({ ...w, room: 0.105 }, 5000, 0.01);
  expect(trial.plans.length).toBeGreaterThan(0);
  expect(trace(trial.plans[0]).outside).toBeLessThan(0.103);
});
it("keeps a small audit unfinished and shows the wider reversal for a 60 then two 45s", () => {
  const narrow = { ...w, offset: 0.375, set: "single" as const, room: 1.4448 };
  expect(evaluateWindow(narrow, 1).budget).toBe(1);
  expect(evaluateWindow(narrow).excluded).toBe(1);
  const witness = evaluateWindow({ ...narrow, room: 1.45 }, 5000, 0.05);
  expect(trace(witness.plans[0]).outside).toBeLessThan(1.448);
});
it("retains all planted triples with an independently specified middle corner", () => {
  for (const c of frozen.filter((r) => r.seq.length === 3)) {
    const turns = c.seq as Set3;
    const p = reconstruct(
      { turns, x: 36, startY: 3.9375, end: c.terminal, source: "print" },
      { rolls: c.rolls, cuts: c.cuts },
    );
    const x = p.centers[1].x;
    const guard = { left: x - 1e-7, right: x + 1e-7 };
    const r = checkFamily(turns, "print", c.terminal, 36, 36, 10000, 22, guard);
    expect(r.status).toBe("open");
  }
});
