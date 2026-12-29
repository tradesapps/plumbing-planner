import { it, expect } from "vitest";
import { sharedWalk, rollOptions } from "../src/reach/shared-walk";
import { placeOutlet } from "../src/reach/outlet-proposal";
it("previews on demand and replays each active grid with the chosen bound", () => {
  const empty = sharedWalk(false, 0, "reuse");
  expect(empty.alternatives).toHaveLength(0);
  const compare = sharedWalk(false, 0, "reuse", 0, 0, undefined, true);
  expect(compare.alternatives.map((x) => x.denominator)).toEqual(rollOptions);
  expect(compare.accepted).toEqual(empty.accepted);
  for (const n of rollOptions) {
    const before = sharedWalk(false, 0, "reuse", 0, 0, n);
    expect(before.accepted).toEqual(empty.accepted);
    const a = sharedWalk(false, 1, "reuse", 0, 0, n);
    const b = sharedWalk(false, 2, "reuse", 0, 0, n);
    expect(a.accepted).toEqual(before.pinned);
    expect(b.accepted).toEqual(before.final);
    expect(a.accepted.locks.pipe).toBe("pin");
    expect(b.accepted.pose.gap).toBe(a.accepted.pose.gap);
    expect(b.accepted.pose.tail).toBe(a.accepted.pose.tail);
    expect(b.steps.commands.reduce(placeOutlet, b.steps.start)).toEqual(
      b.accepted,
    );
    for (const cmd of b.steps.commands)
      expect(
        (cmd.type === "placeTwo" ? cmd.errors : cmd.held?.errors)?.turn,
      ).toBe(before.optimized!.covered);
  }
});
it("discards old comparisons when the targets change", () => {
  expect(sharedWalk(false, 0, "reuse", 0, 0, 128).connector).toBe(4.5546875);
  expect(() => sharedWalk(false, 0, "tight", 0, 0, 128)).toThrow();
  expect(
    sharedWalk(false, 0, "tight", 0, 0, null).optimized!.covered,
  ).toBeCloseTo(0.25613, 4);
  expect(() => sharedWalk(false, 0, "change", 0, 0, null)).toThrow();
  expect(() => sharedWalk(false, 0, "reuse", 0, 0, 22)).toThrow();
  expect(sharedWalk(false, 0, "reuse").connector).toBe(4.5625);
});
