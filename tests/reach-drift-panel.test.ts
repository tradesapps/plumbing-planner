import { expect, it } from "vitest";
import { describeDrift } from "../src/reach/drift-panel";
import { assemblyCheck } from "../src/reach/assembly-check";
import { connectorDemo } from "../src/reach/connector-demo";
it("names the failing heading and actual cut, or shows the checked heading allowance", () => {
  const s = connectorDemo();
  s.pose = { ...s.pose, roll: 23.456, turn: -75, gap: 2.75 };
  const r = {
    firstError: 0.4,
    minimum: 0.25,
    maxCut: 4.5,
    limits: { position: 0.0625, direction: 1 },
    saw: 1 / 32,
    error: 0.5,
  };
  expect(describeDrift(assemblyCheck(s, r, "new", 0.05))).toContain(
    "Miss at heading -0.05° · cut 4.21875″",
  );
  expect(describeDrift(assemblyCheck(s, r, "new", 0.005))).toContain(
    "±0.005° checked",
  );
});
