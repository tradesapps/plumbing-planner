import { it, expect } from "vitest";
import { commonPair } from "../src/reach/common-pair";
import { pairSummary } from "../src/reach/common-panel";
import { connectorDemo } from "../src/reach/connector-demo";
const r = {
  firstError: 0.425,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("names narrow fits and preserves the difference between a cutoff and a conflict", () => {
  const s = connectorDemo();
  const describe = (first: number, firstError: number, budget = 48) =>
    pairSummary(commonPair(s, { ...r, firstError }, first, budget), r);
  expect(describe(23.411, 0.425)).toContain("Very little verified margin");
  expect(describe(23.411, 0.425, 1)).toContain("budget reached");
  expect(describe(23.456, 0.43)).toContain("No shared cut and turn");
  expect(describe(23.456, 0.5)).toContain(
    "No shared turn at the tested first positions",
  );
});
