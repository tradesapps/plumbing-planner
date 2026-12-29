import { it, expect } from "vitest";
import d from "../examples/place-two.json";
import { read } from "../src/reach/session";
import { previewProposal } from "../src/reach/proposal-file";
import { placeOutlet, type PlaceOutlet } from "../src/reach/outlet-proposal";
import { nearestOutlet } from "../src/reach/outlet-cone";
const s = read(JSON.stringify(d.start));
const cmd = d.commands[0];
it("pins only the connector, allowing another bend and outlet solution", () => {
  const next = previewProposal(s, JSON.stringify(d)).next;
  expect(next.locks).toEqual({ ...s.locks, pipe: "pin" });
  expect(next.pose.gap).toBe(3);
  expect(next.pose.turn).toBe(61);
  const result = nearestOutlet(next, cmd.point, { ...cmd, degrees: 0 });
  expect(result.fit!.pose.turn).toBeCloseTo(60, 10);
  expect(result.fit!.pose.gap).toBe(next.pose.gap);
  expect(() => placeOutlet(next, cmd as PlaceOutlet)).toThrow(/free connector/);
  expect(next.outlet).toEqual(s.outlet);
});
it("blocks incompatible cuts and stale changes to the prefix", () => {
  for (const edit of [
    { connector: 4.2, cut: 5.6321 },
    { connector: undefined },
    { angle: 45 },
    { pin: "first" },
    { gap: 0 },
    { degrees: 0 },
  ]) {
    expect(() => placeOutlet(s, { ...cmd, ...edit } as PlaceOutlet)).toThrow();
  }
  expect(s).toEqual(d.start);
});
