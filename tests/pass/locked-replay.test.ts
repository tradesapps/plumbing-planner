import { it, expect } from "vitest";
import {
  challenges,
  comparePins,
  reopenLocked,
} from "../../src/pass/locked-replay";
import { lockedPacket } from "../../src/pass/locked";

it("replays the original drops with and without both vent ends", () => {
  expect(challenges).toHaveLength(125);
  for (const [id, outcomes] of [
    ["P02-2", ["clash", "allowance", "pass"]],
    ["P10-3", ["clash", "clash", "allowance"]],
    ["P01-4", ["clash", "clash", "clash"]],
    ["P02-1", ["pass", "pass", "pass"]],
  ] as const) {
    const rows = comparePins(id);
    expect(rows.map((q) => q.result.pick.status)).toEqual(outcomes);
    for (const r of rows)
      expect(
        r.result.options.every((v) => v.index === rows[0].result.pick.index),
      ).toBe(true);
  }
});
it("restores a full choice by both stops, including off-grid pinned cuts", () => {
  for (const i of [0, 1, 2]) {
    const { s, result } = comparePins("P02-1")[i];
    const data = JSON.stringify(lockedPacket(s, result.pick.id));
    const r = reopenLocked(data);
    expect(r.chosen.id).toBe(result.pick.id);
    expect(r.s).toEqual(s);
    expect(JSON.parse(JSON.stringify(lockedPacket(r.s, r.chosen.id)))).toEqual(
      JSON.parse(data),
    );
  }
});
it("rejects stale exports, modified stops and mismatched clearances", () => {
  const { s, result } = comparePins("P02-2")[2];
  const saved = JSON.stringify(lockedPacket(s, result.pick.id));
  for (const mutate of [
    (p: any) => (p.selection.setup.depth = 1.567),
    (p: any) => (p.pins.drop[0][1] += 1e-9),
    (p: any) => (p.crossingB.clearance = 21),
    (p: any) => (p.selection.setup.locks.other = {}),
    (p: any) => p.selection.setup.locks.drop[1].pop(),
    (p: any) => (p.selection.setup.between = false),
    (p: any) => (p.selection.id = "wrong"),
  ]) {
    const p = JSON.parse(saved);
    mutate(p);
    expect(() => reopenLocked(JSON.stringify(p))).toThrow();
  }
});
