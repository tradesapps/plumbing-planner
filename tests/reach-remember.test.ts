import { it, expect } from "vitest";
import {
  fresh,
  apply,
  read,
  restore,
  remember,
  forget,
  recall,
} from "../src/reach/session";
import { targetAt, targetFrom } from "../src/reach/solve";
import { fitEnds } from "../src/reach/ends";
import data from "../examples/remember.json";
const endpoint = data.commands[1].target as number[];
it("remembers a target independent of pose and mutable vectors", () => {
  const s = fresh();
  const t = targetAt(s.pose);
  const next = remember(s, t);
  t.point.x += 1;
  expect(recall(next)).toEqual(targetAt(s.pose));
  expect(s).not.toHaveProperty("outlet");
  const other = apply(next, { type: "place", change: { gap: 5 } });
  expect(recall(other)).toEqual(targetAt(s.pose));
  expect(restore(s, JSON.stringify(other))).toEqual(other);
  expect(forget(next)).toEqual(s);
  expect(() => recall(s)).toThrow(/No remembered/);
});
it("preserves a remembered end when an installed trap blocks both choices", () => {
  const start = remember(fresh(), targetFrom(endpoint));
  const moved = apply(start, { type: "place", change: { trap: 90 } });
  const locked = apply(moved, {
    type: "lock",
    part: "trap",
    state: "installed",
  });
  const json = JSON.stringify(locked);
  const next = read(json);
  expect(next.outlet).toEqual(endpoint);
  for (const a of [45, 22.5] as const)
    expect(fitEnds(next, recall(next), a)).toHaveProperty("reason");
  expect(next).toEqual(locked);
  expect(forget(next).locks.trap).toBe("installed");
  expect(() => restore(next, JSON.stringify(start))).toThrow();
});
it("requires a complete usable end on import while accepting previous sessions", () => {
  const s = fresh();
  expect(read(JSON.stringify(s))).toEqual(s);
  for (const outlet of [
    null,
    "1",
    [],
    [1, 2, 3, 0, 0, 0],
    [1, 2, 3, 4, 5, 6, 7],
    [1, 2, 3, 4, 5, null],
    [0, 0, 0, 1e308, 0, 0],
  ])
    expect(() => read(JSON.stringify({ ...s, outlet }))).toThrow(/outlet/);
});
