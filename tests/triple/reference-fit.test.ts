import { it, expect } from "vitest";
import { referenceFit } from "../../src/triple/reference-fit";
import { visible } from "../../src/triple/exposed";
import { stop } from "../../src/triple/mixed";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
import tables from "../../src/triple/bim.json";
const get = (id: string) =>
  ([...a, ...b] as Challenge[]).find((q) => q.id === id)!;
it("compares the two manufacturer rows together and keeps the original single-change control", () => {
  expect(stop(60, "family")).toEqual(tables["319"].row.A);
  expect(stop(22.5, "family")).toEqual(tables["324"].row.A);
  expect(stop(60, "revit324")).toBe(1.25);
  expect(stop(45, "family")).toBe(stop(45, "print"));
});
it("removes both adjacent stop changes without moving any elbow", () => {
  const q = get("A05");
  const r = referenceFit(q, 0.25);
  expect(r.kind).toBe("recut");
  expect(r.held!.error).toBeCloseTo(0.80781548875, 9);
  const original = r.printed!,
    p = r.p!;
  expect(p.build.rolls).toEqual(original.build.rolls);
  const changes = [0.06, 0.25, 0.38, 0.19];
  p.build.cuts.forEach((c, i) =>
    expect(original.build.cuts[i] - c).toBeCloseTo(changes[i], 10),
  );
  p.check.centers.forEach((c, i) =>
    expect(c.distanceTo(original.check.centers[i])).toBeLessThan(1e-10),
  );
  expect(visible(p)).toBeGreaterThan(0.25);
  expect(q.s.source).toBe("print");
  expect(referenceFit(get("A08"), 0.25).kind).toBe("kept");
});
it("checks framing and both hub gaps before retaining an order", () => {
  for (const [key, fail, kind] of [
    ["A19", "frame", "changed"],
    ["A07", "gap", "same"],
    ["A02", "gap", "changed"],
  ]) {
    const q = get(key),
      r = referenceFit(q, 0.25);
    expect(r.held!.fail).toBe(fail);
    expect(r.held!.p).toBeNull();
    expect(r.kind).toBe(kind);
    expect(r.p!.s.end).toEqual(q.s.end);
    expect(r.p!.s.source).toBe("family");
    expect(r.p!.check.agrees).toBe(true);
    expect(r.p!.clearance.separate).toBe(true);
    expect(visible(r.p!)).toBeGreaterThanOrEqual(0.25);
  }
});
it("keeps the print success separate from a full table exclusion and a budget stop", () => {
  const q = get("B05");
  const r = referenceFit(q, 0.25);
  expect(r.printed).toBeTruthy();
  expect(r.p).toBeNull();
  expect(r.kind).toBe("excluded");
  expect(r.tested).toHaveLength(27);
  expect(referenceFit(q, 0.25, 0).kind).toBe("unfinished");
});
