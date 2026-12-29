import { replay } from "./reach/reference";
import { it, expect } from "vitest";
import { parseLimits } from "../src/reach/lab-limits";
import { labPair, advancePair } from "../src/reach/lab-pair";
import demo from "../examples/lab-pair.json";
const ref = demo.commands[0],
  input = { ...ref, ...ref.errors };
const raw = JSON.stringify({
  ...demo.start,
  locks: { ...demo.start.locks, pipe: "installed" },
});
it("does not silently relax stock, angular or grade inputs", () => {
  for (const patch of [
    { minCut: 0.75 },
    { maxCut: 37 },
    { minConnector: 1.499 },
    { maxConnector: 13.51 },
    { maxConnector: 1.4 },
    { minCut: 9 },
    { turn: 181 },
    { degrees: -1 },
    { tolerance: NaN },
    { connector: -0.1 },
    { outlet: Infinity },
    { minimumFall: -0.1 },
  ])
    expect(() => parseLimits({ ...input, ...patch }, true)).toThrow();
  expect(parseLimits({ ...input, minimumFall: 0 }, true).minimumFall).toBe(0);
  expect(
    parseLimits({ ...input, minimumFall: NaN }, false).minimumFall,
  ).toBeUndefined();
});
it("re-solves a length miss and stores the original explicit limits on both commands", () => {
  const req = { ...input, connector: 0, turn: 0, outlet: 0 };
  const short = labPair(raw, parseLimits({ ...req, maxCut: 6 }, false));
  expect(short.plan).toBeNull();
  const fit = labPair(raw, parseLimits({ ...req, maxCut: 8 }, false));
  expect(fit.plan!.outlets).toEqual([5.75, 7.0625]);
  const b = advancePair(advancePair(fit, raw), raw);
  expect(b.accepted.locks.pipe).toBe("installed");
  // With no saw/roll uncertainty the coarser 1/16 mark becomes feasible.
  const end = replay(b.accepted.pose);
  const miss = Math.hypot(
    ...end
      .slice(0, 3)
      .map(
        (n, i) => n + b.accepted.pose.tail! * end[i + 3] - b.ends[1].point[i],
      ),
  );
  expect(miss).toBeLessThanOrEqual(ref.tolerance);
  expect(miss + 0.01).toBeGreaterThan(ref.tolerance);
  for (const cmd of b.steps.commands) {
    expect(cmd.maxCut).toBe(8);
    expect(cmd.minimumFall).toBeUndefined();
    expect(cmd.type === "placeOutlet" && cmd.held?.errors).toEqual({
      connector: 0,
      outlet: 0,
      turn: 0,
    });
  }
});
