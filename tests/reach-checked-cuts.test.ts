import { it, expect } from "vitest";
import { connectorDemo } from "../src/reach/connector-demo";
import { planConnector } from "../src/reach/lab-connector";
import { checkedCuts, cutSummary } from "../src/reach/checked-cuts";
import { firstAt } from "../src/reach/pair-map";
import { combinedWindow } from "../src/reach/combined-window";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("shows the checked window on the original job, not the temporary first pin", () => {
  const s = connectorDemo(),
    trial = firstAt(s, 23.456);
  const read = checkedCuts(planConnector(trial, r), s)!;
  const a = read(-75);
  expect(read(-75)).toBe(a);
  expect(a.first).toBe(0.4);
  expect(a.ticks).toEqual([4.25]);
  expect(cutSummary(a)).toContain("4.2459621–4.2538201");
  const b = read(-75.35);
  expect(b.ticks).toEqual([]);
  expect(b.checked![0]).toBeGreaterThan(4.25);
  expect(b.checked![1]).toBeLessThan(4.253);
  const other = checkedCuts(
    planConnector(trial, { ...r, firstError: 0.5 }),
    s,
  )!;
  expect(cutSummary(other(-75))).toContain("No common cut");
  expect(
    checkedCuts(planConnector(trial, { ...r, firstError: 0 }), s),
  ).toBeUndefined();
});
it("keeps untested and unresolved lengths separate", () => {
  const s = connectorDemo();
  const out = cutSummary(combinedWindow(s, r, 23.456, -75, 0));
  expect(out).toContain("No length verified yet");
  expect(out).toContain("Outer bound");
  expect(out).not.toContain("No common cut");
});
