import { it, expect } from "vitest";
import { apply, read } from "../src/reach/session";
import { nearestPiece } from "../src/reach/nearest-piece";
import { placePiece, tryPiece } from "../src/reach/place-piece";
import { lastRoll } from "../src/reach/last-roll";
import { replay } from "./reach/reference";
import example from "../examples/remainder.json";
const s = read(JSON.stringify(example.start));
function placeAndPin(n?: number) {
  const proposal = nearestPiece(s).rows[1].continuous!;
  const after = placePiece(
    s,
    n === undefined
      ? proposal.replay.commands[0]
      : tryPiece(s, "pipe", n).plan!.replay.commands[0],
  );
  return read(
    JSON.stringify(apply(after, { type: "lock", part: "pipe", state: "pin" })),
  );
}
it("separates placing a piece from matching both point and axis with the final elbow", () => {
  const a = placeAndPin();
  const { next, before, after } = lastRoll(a);
  expect(a.pose.gap).toBeCloseTo(5.5, 12);
  expect(before.miss).toBeCloseTo(1.657039839, 8);
  expect(before.degrees).toBeCloseTo(13.124036229, 8);
  expect(next).toEqual({ ...a, pose: { ...a.pose, turn: 94.75 } });
  expect(after.miss).toBeLessThan(1e-10);
  expect(after.degrees).toBeLessThan(1e-10);
  const end = replay(next.pose);
  for (const [i, x] of end.entries()) {
    expect(x + (i < 3 ? next.pose.tail! * end[i + 3] : 0)).toBeCloseTo(
      s.outlet![i],
      11,
    );
  }
});
it("rejects an incompatible held length without changing the pinned piece or the outlet", () => {
  const a = placeAndPin(6.875),
    before = JSON.stringify(a);
  expect(() => lastRoll(a)).toThrow(/0.125″ short/);
  expect(() => lastRoll(placeAndPin(7.25))).toThrow(/0.25″ past/);
  expect(JSON.stringify(a)).toBe(before);
  expect(() => lastRoll(s)).toThrow();
  expect(() =>
    lastRoll({ ...a, locks: { ...a.locks, last: "installed" } }),
  ).toThrow();
});
it("keeps an installed connector exactly in place when recovering the roll", () => {
  const a = placeAndPin();
  a.locks.pipe = "installed";
  const { next } = lastRoll(a);
  expect(next.locks).toEqual(a.locks);
  expect(next.pose.gap).toBe(a.pose.gap);
});
