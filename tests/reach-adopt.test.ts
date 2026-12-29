import { it, expect } from "vitest";
import {
  adopt,
  apply,
  availablePins,
  fresh,
  remember,
  read,
} from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { land } from "../src/reach/land";
import { atRoll } from "../src/reach/rolls";
import { build } from "../src/reach/model";

it("holds the chosen bend through a second fit with a different end", () => {
  const s = remember(fresh(), targetAt(fresh().pose));
  const a = atRoll(s, [-7, 4, -13], 120).fit!;
  const accepted = adopt(s, a.pose, "first");
  expect(accepted.pose).toEqual(a.pose);
  expect(accepted.locks).toEqual({ ...s.locks, first: "pin" });
  expect(availablePins(accepted, a.pose)).toEqual(["pipe", "last", "tail"]);
  const restored = read(JSON.stringify(accepted));
  const b = land(restored, [-7, 5, -13]).fit!;
  const next = adopt(restored, b.pose);
  expect(build(next.pose).face1).toEqual(build(a.pose).face1);
  expect(next.pose.turn).not.toBe(a.pose.turn);
  expect(next.pose.gap).not.toBe(a.pose.gap);
  expect(next.outlet).toEqual(s.outlet);
  expect(() => adopt(next, s.pose, "pipe")).toThrow(/fixed/);
});
it("holds installed pieces and rejects redundant or absent pins atomically", () => {
  const s = apply(fresh(), { type: "lock", part: "first", state: "installed" });
  const original = JSON.stringify(s);
  for (const part of ["lead", "trap", "first", "tail"] as const)
    expect(() => adopt(s, s.pose, part)).toThrow();
  expect(adopt(s, s.pose, "pipe").locks).toEqual({ ...s.locks, pipe: "pin" });
  expect(JSON.stringify(s)).toEqual(original);
});
it("turns a proposed trap link into an actual pin without marking it installed", () => {
  const s = fresh();
  const p = { ...s.pose, trap: 20, lead: 3 };
  const next = adopt(s, p, "lead");
  expect(next.locks.lead).toBe("pin");
  expect(next.locks.trap).toBe("free");
  expect(() => adopt(next, { ...p, trap: 30 })).toThrow();
});
