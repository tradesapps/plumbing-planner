import { it, expect } from "vitest";
import { bands, describeMap } from "../src/reach/first-panel";
import { connectorDemo } from "../src/reach/connector-demo";
import { firstMap } from "../src/reach/first-map";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("distinguishes a known single fit inside an unresolved domain from an excluded map", () => {
  const s = connectorDemo(),
    limited = firstMap(s, r, 1);
  expect(describeMap(limited)).toContain("0 checked ranges");
  expect(describeMap(limited)).toContain("Other fits may exist");
  const chart = bands(limited, limited.probe!.roll);
  expect(chart).toContain("<circle");
  expect(chart).toContain("#ecac34");
  expect(chart).not.toContain("#007d75");
  const excluded = firstMap(s, { ...r, firstError: 0.5 });
  expect(describeMap(excluded)).toContain("new pipe at these limits");
  expect(bands(excluded)).not.toContain("#ecac34");
});
