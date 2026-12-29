import { it, expect } from "vitest";
import { apply, fresh, read } from "../src/reach/session";
import { fixedSummary, openLabCopy } from "../src/reach/outlet-handoff";
import { envelope } from "../src/reach/envelope";
it("copies a saved lab assembly with actual cuts, installed records and remembered end", () => {
  const s = apply(fresh(), {
    type: "place",
    change: { trap: 17.392, lead: 2.87, tail: 7.042, gap: 2.213, turn: 136.28 },
  });
  s.outlet = [1, 2, 3, 0, 1, 0];
  s.locks.last = "installed";
  s.locks.trap = "pin";
  const copy = openLabCopy(fresh(), JSON.stringify(s));
  expect(copy.s).toEqual(s);
  expect(fixedSummary(copy.s)).toBe("trap pinned · second elbow installed");
  expect(envelope(copy.s, copy.xyz).options).toHaveLength(1);
  expect(read(JSON.stringify(copy.s))).toEqual(s);
});
it("rejects invalid, missing and incompatible jobs without losing a pin", () => {
  const s = apply(fresh(), { type: "place", change: { trap: 42 } });
  s.locks.first = "pin";
  const before = JSON.stringify(s);
  for (const raw of [
    null,
    "bad",
    JSON.stringify(fresh()),
    JSON.stringify({ ...s, locks: fresh().locks }),
  ])
    expect(() => openLabCopy(s, raw)).toThrow();
  expect(() => openLabCopy(fresh(), JSON.stringify(fresh()))).toThrow(/trap/);
  expect(JSON.stringify(s)).toBe(before);
});
