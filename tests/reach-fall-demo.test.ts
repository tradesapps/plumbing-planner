import { it, expect } from "vitest";
import { fallDemo } from "../src/reach/fall-demo";
import { fallTurns, tryFall } from "../src/reach/fall-turn";
import { fallPair, fallMap } from "../src/reach/fall-map";
import { adopt, read, apply } from "../src/reach/session";
import { build } from "../src/reach/model";
it("recovers the rising example and keeps the pinned prefix on a second adjustment", () => {
  const s = fallDemo();
  expect(fallTurns(s).connectorOK).toBe(false);
  const pair = fallPair(s, 0.25, 23.456, -115.5);
  const held = read(JSON.stringify(adopt(s, pair.pose, "first")));
  expect(held.locks).toMatchObject({ trap: "pin", first: "pin", last: "free" });
  expect(fallMap(held).range).toEqual([23.456, 23.456]);
  const adjusted = adopt(held, tryFall(held, 0.25, -45).pose);
  expect(build(adjusted.pose).face1).toEqual(build(held.pose).face1);
  expect(
    build(adjusted.pose).point.distanceTo(build(held.pose).point),
  ).toBeGreaterThan(1);
  expect(() => fallPair(held, 0.25, 0, -90)).toThrow();
  expect(s.pose.roll).toEqual(135);
});
it("does not repin or turn an installed first elbow", () => {
  const s = apply(fallDemo(), {
    type: "lock",
    part: "first",
    state: "installed",
  });
  expect(fallMap(s).range).toBeNull();
  expect(() => adopt(s, s.pose, "first")).toThrow();
});
