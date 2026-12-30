import { describe, it, expect } from "vitest";
import { combine, combinedPacket } from "../../src/pass/combine";
import { solveTandem, tandem, windows } from "../../src/pass/tandem";
describe("use the crossing as a wye", () => {
  const p = { a: 120, b: 134 };
  it("shortens only the unheld shower diagonal, splitting B before its held elbow", () => {
    const separate = solveTandem(p, "b");
    expect(separate.state).toBe("excluded");
    const joint = combine(p, "b").proposal!;
    expect(joint.join).toEqual(separate.initial.crossing);
    expect(joint.diagonal.a).toEqual(separate.initial.A.pipes.diagonal.a);
    expect(joint.diagonal.length).toBeCloseTo(23.692491376, 8);
    expect(joint.link.length).toBeCloseTo(11.123037865, 8);
    expect(joint.feed.length + 5 + joint.link.length).toBeCloseTo(
      separate.initial.B.pipes.feed.length,
      10,
    );
    const q = combinedPacket(joint);
    expect(q.combined.b.diagonal).toEqual(q.pins.initialB);
    expect(q.combined.main).toHaveLength(2);
    expect(q).not.toHaveProperty("station");
    expect(q).not.toHaveProperty("cuts");
  });
  it("never silently splits a held feed or shortens a held diagonal", () => {
    for (const hold of ["a", "both"] as const)
      expect(combine(p, hold).proposal).toBeNull();
    expect(combine(p, "b", true).proposal).toBeNull();
  });
  it("can move the loose shower elbow if there is not enough link", () => {
    const t = combine({ a: 136, b: 120 }, "b").proposal!;
    expect(t.layout.a).toBeLessThan(136);
    expect(t.exposed).toBeGreaterThan(0);
    expect(t.layout.B.pipes.diagonal).toEqual(
      tandem({ a: 136, b: 120 }).B.pipes.diagonal,
    );
    expect(t.clearance).toBeGreaterThan(0);
  });
  it("restricts the trial to both lip stops and the previous elbow window", () => {
    const start = windows.a[0] + 4.38 / Math.hypot(1, 1 / 48);
    expect(combine({ a: 120, b: start - 0.001 }, "b").proposal).toBeNull();
    expect(
      combine({ a: 120, b: start + 0.001 }, "b").proposal!.exposed,
    ).toBeCloseTo(0.0005, 6);
  });
});
