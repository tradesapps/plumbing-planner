import { it, expect } from "vitest";
import { tryPiece, placePiece } from "../src/reach/place-piece";
import { fresh, read } from "../src/reach/session";
import { witnesses, replay } from "./reach/reference";
import fixed from "../examples/fixed-lab.json";
const s = read(JSON.stringify(fixed));
it("places one piece after an installed elbow without claiming the goal is met", () => {
  const r = tryPiece(s, "tail", 7.502),
    p = r.plan!;
  expect(r.shown).toBeCloseTo(6.752, 12);
  expect(p.travel).toBeCloseTo(6.752, 12);
  expect(p.miss).toBeCloseTo(0.502, 12);
  expect(p.degrees).toBeCloseTo(0, 10);
  expect(p.next.locks).toEqual(s.locks);
  expect(p.next.outlet).toEqual(s.outlet);
  expect(p.end).toEqual(p.point);
  expect(
    placePiece(s, JSON.parse(JSON.stringify(p.replay.commands[0]))),
  ).toEqual(p.next);
  expect(s.pose.tail).toBeNull();
});
it("matches the independent socket walk with a new connector and tail on both pairs", () => {
  for (const p of witnesses) {
    const start = fresh();
    start.pose = {
      ...start.pose,
      ...p,
      angle: p.angle as 22.5 | 45,
      lead: p.trap === null ? null : 1,
    };
    const a = tryPiece(start, "pipe", 4.511).plan!;
    const b = tryPiece(a.next, "tail", 7.502).plan!;
    const v = replay({ ...p, gap: 3.011 });
    expect(b.miss).toBeNull();
    for (let i = 0; i < 3; i++) {
      expect(b.point[i]).toBeCloseTo(v[i] + 6.752 * v[i + 3], 11);
      expect(b.start[i]).toBeCloseTo(v[i] - 0.75 * v[i + 3], 11);
      expect(b.movement[i]).toBeCloseTo(6.752 * v[i + 3], 11);
      expect(b.axis[i]).toBeCloseTo(v[i + 3], 11);
    }
  }
});
it("seats one or two inlet ends and translates the downstream parts", () => {
  const f = fresh();
  const a = tryPiece(f, "lead", 3);
  expect(a.plan!.next.pose.lead).toBe(2.25);
  expect(a.plan!.movement[2]).toBeCloseTo(-2.25, 12);
  const b = tryPiece({ ...s, locks: f.locks }, "lead", 3);
  expect(b.hubs).toBe(2);
  expect(b.plan!.next.pose.lead).toBe(1.5);
  expect(b.plan!.movement[0]).toBeCloseTo(0.5, 12);
});
it("retains a cut between marks and reports signed deficits and strict extension limits", () => {
  const f = fresh();
  f.pose.tail = 0.001;
  expect(tryPiece(f, "tail", 0.751).plan!.next.pose.tail).toBe(0.001);
  expect(tryPiece(f, "pipe", 1.5).plan!.next.pose.gap).toBe(0);
  expect(tryPiece(f, "pipe", 1.25)).toMatchObject({ plan: null, shown: -0.25 });
  expect(tryPiece(f, "tail", 0.75).plan).toBeNull();
  expect(tryPiece(f, "lead", 36.751).plan).toBeNull();
  expect(tryPiece(f, "pipe", 13.5).plan!.next.pose.gap).toBe(12);
  expect(() => tryPiece(f, "pipe", NaN)).toThrow();
  expect(() => tryPiece(f, "last" as "tail", 2)).toThrow();
});
it("rejects stale or held commands including a changed remembered point", () => {
  expect(tryPiece(s, "pipe", 4).plan).toBeNull();
  expect(tryPiece(s, "lead", 3).plan).toBeNull();
  const c = tryPiece(s, "tail", 7).plan!.replay.commands[0];
  for (const stale of [
    { ...s, outlet: undefined },
    { ...s, pose: { ...s.pose, turn: 60.1 } },
    { ...s, locks: { ...s.locks, tail: "installed" as const } },
  ]) {
    expect(() => placePiece(stale, c)).toThrow();
  }
  expect(() => placePiece(s, { ...c, part: "pipe" })).toThrow();
  expect(() => placePiece(s, { ...c, cut: 0.74 })).toThrow();
});
