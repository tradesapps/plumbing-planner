import { it, expect } from "vitest";
import { shoulder } from "../../src/triple/shoulder";
import { recoverReturn, type Challenge } from "../../src/triple/return-batch";
import inputsA from "./returns/A-inputs.json";
import inputsB from "./returns/B-inputs.json";
const controls = [...inputsA, ...inputsB] as Challenge[];
const original = controls[4];
function at(d: number): Challenge {
  const s = original.s;
  return {
    ...original,
    s: { ...s, end: { ...s.end, y: s.end.y - d }, turns: [60, 22.5, 45] },
  };
}
it("preserves the 4096 stop and rules out the order only with the seated body constraint", () => {
  expect(recoverReturn(at(0)).status).toBe("budget");
  expect(shoulder(at(0), 0).status).toBe("budget");
  for (const d of [0, 0.25, 0.325])
    expect(shoulder(at(d)).status).toBe("excluded");
  for (const d of [0.326, 0.375]) {
    const x = shoulder(at(d));
    expect(x.status).toBe("witness");
    expect(x.p!.clearance.margin).toBeGreaterThan(0.00001);
    expect(x.p!.check.ends[3].y).toBeCloseTo(original.s.end.y - d, 9);
  }
});
it("keeps all fixed-order controls after accounting for hub reach", () => {
  for (const q of controls)
    expect(shoulder(q).status).toBe(
      q.group === "shallow" ? "excluded" : "witness",
    );
});
