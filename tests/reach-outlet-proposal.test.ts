import { it, expect } from "vitest";
import {
  outletProposal,
  placeOutlet,
  type PlaceOutlet,
} from "../src/reach/outlet-proposal";
import { fresh, read } from "../src/reach/session";
import example from "../examples/place-outlet.json";
const s = fresh();
s.pose = { ...s.pose, trap: 0, lead: 1, tail: 2, roll: 0 };
s.locks.pipe = "installed";
const cmd = example.commands[2] as PlaceOutlet;
it("replays a proposal without modifying its reference job", () => {
  const { replay, next } = outletProposal(s, cmd);
  const doc = JSON.parse(JSON.stringify(replay));
  expect(placeOutlet(read(JSON.stringify(doc.start)), doc.commands[0])).toEqual(
    next,
  );
  expect(next.locks.pipe).toBe("installed");
  expect(next.locks.last).toBe("pin");
  expect(next.pose).toEqual({ ...s.pose, turn: 27, tail: 4.1875 });
  expect(s.pose.turn).toBe(0);
  expect(s.locks.last).toBe("free");
});
it("rejects changes to protected pieces, unsupported keys and missed constraints", () => {
  for (const edit of [
    { turn: 28 },
    { cut: 5 },
    { cut: undefined },
    { minCut: 6 },
    { pin: "first" },
    { gap: 2 },
    { install: true },
    { degrees: 1, axis: [0, 1, 0] },
    { tolerance: 0.11 },
  ]) {
    expect(() => placeOutlet(s, { ...cmd, ...edit } as PlaceOutlet)).toThrow();
  }
  const glued = structuredClone(s);
  glued.locks.tail = "installed";
  expect(() => placeOutlet(glued, cmd)).toThrow(/held/);
});
