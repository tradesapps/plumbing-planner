import { expect, it } from "vitest";
import { headingWindow } from "../src/reach/heading-window";
import { swingSummary } from "../src/reach/swing-panel";
import { connectorDemo } from "../src/reach/connector-demo";
it("separates bad fall and a heading exclusion from a cutoff", () => {
  const s = connectorDemo();
  s.pose = { ...s.pose, roll: 23.456, turn: -75, gap: 2.75, trap: -20 };
  const r = {
    firstError: 0.4,
    minimum: 0.25,
    maxCut: 4.5,
    limits: { position: 0.0625, direction: 1 },
    saw: 1 / 32,
    error: 0.5,
  };
  expect(swingSummary(headingWindow(s, r, "new", 0.005, 0))).toContain(
    "No heading verified yet.",
  );
  expect(swingSummary(headingWindow(s, r, "new", 0.05))).toContain(
    "No heading meets",
  );
  expect(
    swingSummary(headingWindow(s, { ...r, minimum: 25 }, "existing", 0)),
  ).toContain("cannot fix this fall.");
});
