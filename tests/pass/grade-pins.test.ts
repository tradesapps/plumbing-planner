import { it, expect } from "vitest";
import { locked, lockedPacket, type Setup } from "../../src/pass/locked";
import { comparePins } from "../../src/pass/locked-replay";
import { ventBetween } from "../../src/pass/vent-choice";

it("recovers a bare failure without moving the lower pipe or a hole", () => {
  const original = comparePins("P01-4")[2];
  const before = original.result.pick;
  expect(original.result.coverage).toBe("excluded");
  expect(original.result.near).toHaveLength(0);
  const s: Setup = { ...original.s, pitch: 0.26, between: false };
  const r = locked(s).pick;
  expect(r.status).toBe("pass");
  expect(r.pins.drop).toEqual(before.pins.drop);
  expect(r.q.row.posts.map((p) => p.p)).toEqual(
    before.q.row.posts.map((p) => p.p),
  );
  const packet = lockedPacket(s, r.id);
  expect(packet.upper.pitch).toBe(0.26);
  expect(packet.pins.drop).toEqual(before.pins.drop);
  expect(packet.upper.station.y).not.toBe(before.q.row.fixed.fitting!.join.y);
  expect(() => locked({ ...s, locks: r.pins, pitch: 0.25 })).toThrow(
    /pin changed/,
  );
  expect(locked({ ...s, locks: r.pins }).pick.id).toBe(r.id);
});
it("checks the changed grade for the range, clearance and recorded stop", () => {
  const s: Setup = { depth: 1.563, locks: {}, pitch: 0.26, between: true };
  const m = locked(s);
  expect(m.full.length).toBeGreaterThan(0);
  expect(locked({ ...s, between: false }).full).toHaveLength(0);
  expect(m.pick.q.row.fixed.pitch).toBe(0.26);
  expect(ventBetween(s.depth, true, 2048, 0, 0.25).range.status).toBe(
    "excluded",
  );
  expect(ventBetween(1.559, true, 2048, 0, 0.26).range.status).toBe("excluded");
  for (const pitch of [NaN, 0.24999, 0.26001])
    expect(() => locked({ ...s, pitch })).toThrow();
});
