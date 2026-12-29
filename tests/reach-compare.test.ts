import { it, expect } from "vitest";
import { option, compare } from "../src/reach/compare";
import { apply, fresh, read } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay, witnesses } from "./reach/reference";

const example = targetFrom([4, 0, -14, 0, 0, -1]);
it("compares two independent hand offsets", () => {
  const [a, b] = compare(fresh(), example);
  if ("reason" in a || "reason" in b) throw Error("Missing option");
  expect(a.connectorCut).toBeCloseTo(4 * Math.SQRT2 - 3, 8);
  expect(a.tailCut).toBeCloseTo(6.25, 8);
  expect(b.connectorCut).toBeCloseTo(9.452504, 5);
  expect(b.tailCut).toBeCloseTo(2.593146, 5);
  expect(a.pose.roll).toBe(0);
  expect(b.pose.turn).toBe(0);
});
it("replays nonparallel, rolled, trapped and parallel cases independently", () => {
  for (const w of witnesses) {
    const s = apply(fresh(), { type: "place", change: { trap: w.trap } });
    const end = replay(w);
    const target = targetFrom(
      end.map((n, j) => (j < 3 ? n + 2.375 * end[j + 3] : n)),
    );
    const fit = option(s, target, w.angle === 45 ? 45 : 22.5);
    if ("reason" in fit) throw Error(fit.reason);
    expect(fit.pose.tail).toBeCloseTo(2.375, 7);
    const out = replay(fit.pose);
    out
      .slice(0, 3)
      .forEach((n, i) =>
        expect(n + fit.pose.tail! * out[i + 3]).toBeCloseTo(
          target.point.getComponent(i),
          7,
        ),
      );
  }
});
it("retains upstream pins and blocks an installed tail", () => {
  const s = fresh();
  const a = option(s, example, 45);
  if ("reason" in a) throw Error(a.reason);
  const pin = apply(apply(s, { type: "place", change: a.pose }), {
    type: "lock",
    part: "last",
    state: "pin",
  });
  const t = targetFrom([4, 0, -15, 0, 0, -1]);
  expect(option(pin, t, 22.5)).toHaveProperty("reason");
  const b = option(pin, t, 45);
  if ("reason" in b) throw Error(b.reason);
  expect(b.pose).toEqual({ ...a.pose, tail: 6.5 });
  const installed = read(
    JSON.stringify(
      apply(pin, { type: "lock", part: "tail", state: "installed" }),
    ),
  );
  expect(option(installed, t, 45)).toHaveProperty("reason");
  expect(() =>
    apply(installed, { type: "place", change: { tail: null } }),
  ).toThrow(/fixed/);
});
it("migrates version 1 while preserving locks", () => {
  const old = {
    version: 1,
    pose: { angle: 45, gap: 3, turn: 0, roll: 15, trap: null },
    locks: { trap: "free", first: "installed", pipe: "free", last: "free" },
  };
  const s = read(JSON.stringify(old));
  expect(s.pose.tail).toBeNull();
  expect(s.locks.first).toBe("installed");
  expect(option(s, example, 22.5)).toHaveProperty("reason");
});
it("keeps the first elbow in place while changing both cuts", () => {
  const aligned = apply(fresh(), { type: "place", change: { roll: 0 } });
  const s = apply(aligned, { type: "lock", part: "first", state: "pin" });
  const initial = option(s, example, 45);
  const shifted = option(s, targetFrom([5, 0, -14, 0, 0, -1]), 45);
  if ("reason" in initial || "reason" in shifted) throw Error("Missing fit");
  expect(shifted.pose.roll).toBe(s.pose.roll);
  expect(shifted.connectorCut - initial.connectorCut).toBeCloseTo(
    Math.SQRT2,
    8,
  );
  expect(shifted.tailCut - initial.tailCut).toBeCloseTo(-1, 8);
  expect(option(s, targetFrom([0, 4, -14, 0, 0, -1]), 45)).toHaveProperty(
    "reason",
  );
  expect(option(s, targetFrom([3, 0, -14, 0, 0, -1]), 45)).toHaveProperty(
    "reason",
    expect.stringContaining("short"),
  );
  expect(option(s, example, 22.5)).toHaveProperty("reason");
});
