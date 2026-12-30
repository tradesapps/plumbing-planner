import { expect, it } from "vitest";
import { locked, lockedPacket, type Setup } from "../../src/pass/locked";
const initial: Setup = { depth: 1.625, locks: {}, between: true };
const start = locked(initial);
const first = start.original!;
const narrow = { ...initial, depth: 1.571 };
it("pins the selected two endpoints, including unlike drops with the same top", () => {
  expect(start.full).toHaveLength(10);
  for (const r of start.full) {
    const pin = locked({ ...initial, locks: r.pins });
    expect(pin.options.length).toBe(2);
    expect(pin.options.every((row) => row.index === r.index)).toBe(true);
    expect(pin.options.map((row) => row.pins)).toEqual([r.pins, r.pins]);
  }
  const [a, b] = [2, 3].map((index) =>
    start.full.find((o) => o.index === index)!,
  );
  expect(a.pins.drop[0]).toEqual(b.pins.drop[0]);
  expect(a.pins.drop[1]).not.toEqual(b.pins.drop[1]);
});
it("recovers by changing A alone and keeps every saved stop of B below the crossing", () => {
  const held = locked({ ...narrow, locks: first.pins });
  expect(held.full.length + held.near.length).toBe(0);
  expect(held.pick.short).toBeCloseTo(0.00098231841, 10);
  const s = { ...narrow, locks: { drop: first.pins.drop } };
  const selected = locked(s).pick;
  expect(selected.cut).toBe(4.5859375);
  expect(selected.status).toBe("pass");
  const a = lockedPacket(initial, first.id),
    b = lockedPacket(s, selected.id);
  expect(a.wallB).toEqual(b.wallB);
  expect(a.pins.riser).toEqual(b.pins.riser);
  expect(a.pins.holes).toEqual(b.pins.holes);
  expect(a.pins.fixedFeed).toEqual(b.pins.fixedFeed);
  expect(a.pins.initialB).toEqual(b.pins.initialB);
  expect(locked({ ...s, between: false }).pick.status).toBe("allowance");
});
it("retains an off-grid pin after a method change", () => {
  const r = locked(narrow).pick;
  const mark = locked({ ...narrow, between: false, locks: r.pins });
  expect(mark.pick.pins).toEqual(r.pins);
  expect(mark.pick.status).toBe("pass");
});
it("withholds exceptions, collisions and stale selections", () => {
  for (const [depth, status] of [
    [1.57, "allowance"],
    [1.567, "clash"],
  ] as const) {
    const s = { ...initial, depth },
      t = locked(s);
    expect(t.pick.status).toBe(status);
    expect(() => lockedPacket(s, t.pick.id)).toThrow();
  }
  expect(() => lockedPacket(narrow, first.id)).toThrow();
  const damaged = structuredClone(first.pins);
  damaged.vent.ends[1][1] += 0.00001;
  expect(() => locked({ ...initial, locks: damaged })).toThrow();
  damaged.drop[1][2] += 0.00001;
  expect(() => locked({ ...initial, locks: { drop: damaged.drop } })).toThrow();
});
