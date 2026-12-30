import { describe, it, expect } from "vitest";
import {
  tandem,
  solveTandem,
  tandemPacket,
  windows,
  minimum,
  screened,
  port,
} from "../../src/pass/tandem";
describe("adjacent branch on a shared receiver", () => {
  const p = { a: 120, b: 134 };
  it("accepts both solitary paths and catches the exact intersection in space", () => {
    const t = tandem(p);
    expect(t.A.valid && t.B.valid).toBe(true);
    expect(t.kind).toBe("crossing");
    for (const u of [t.A.pipes.diagonal, t.B.pipes.feed]) {
      expect(
        u.a.distanceTo(t.crossing) + u.b.distanceTo(t.crossing),
      ).toBeCloseTo(u.length, 10);
    }
    expect(() => tandemPacket(t)).toThrow();
  });
  it("holds two endpoints, the fixed branch inlet and the entire upper path", () => {
    const t = solveTandem(p, "a");
    const q = t.result!;
    expect(q.A.pipes.diagonal).toEqual(t.initial.A.pipes.diagonal);
    expect(q.B.pipes.diagonal.a).not.toEqual(t.initial.B.pipes.diagonal.a);
    expect(q.row.fixed.start).toEqual(t.initial.row.fixed.start);
    expect(q.row.posts).toEqual(t.initial.row.posts);
    const packet = tandemPacket(q);
    expect(packet.shared.b.feed.a).toEqual(port);
    expect(packet.shared.main).toHaveLength(3);
    expect(
      packet.shared.main.reduce((sum, x) => sum + x.length, 10),
    ).toBeCloseTo(144 / q.A.c, 10);
    expect(packet.shared.exposed).toBeCloseTo(2.38, 10);
    expect(packet).not.toHaveProperty("cuts");
  });
  it("does not release a stubborn pin or call a conservative screen a collision", () => {
    const t = solveTandem(p, "b");
    expect(t.state).toBe("excluded");
    expect(t.result).toBeNull();
    expect(t.shortage).toBeCloseTo(0.3778300965, 9);
    expect(solveTandem({ a: 120, b: 132 }, "b").state).toBe("unresolved");
    expect(solveTandem({ a: 120, b: 115 }, "both").state).toBe("excluded");
    const u = solveTandem({ a: 120, b: 115 }, "b");
    expect(u.result?.B.pipes.diagonal).toEqual(u.initial.B.pipes.diagonal);
    expect(u.result!.a).toBeGreaterThan(120);
  });
  it("checks real exposed straight sections throughout the reversed order at minimum spacing", () => {
    for (const a of [windows.a[0], 123, 130, 133]) {
      const t = tandem({ a, b: a + minimum / Math.hypot(1, 1 / 48) });
      expect(t.collision).toBe(true);
      expect(t.B.pipes.feed.b.distanceTo(t.crossing)).toBeCloseTo(6.5, 10);
    }
    expect(tandem({ a: windows.a[0], b: windows.b[1] }).kind).toBe("crossing");
  });
  it("honors continuous spacing with two held pieces and rejects outside stations", () => {
    const c = 1 / Math.hypot(1, 1 / 48);
    for (const s of [
      minimum - 0.0001,
      minimum,
      screened - 0.0001,
      screened + 0.0001,
    ]) {
      const t = solveTandem({ a: 120, b: 120 - s * c }, "both");
      expect(t.state).toBe(
        s < minimum ? "excluded" : s < screened ? "unresolved" : "found",
      );
    }
    expect(() => tandem({ a: 111, b: 88 })).toThrow();
  });
});
