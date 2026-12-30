import { expect, it } from "vitest";
import inputs from "./returns/A-inputs.json";
import {
  recoverReturn,
  findReturn,
  type Challenge,
} from "../../src/triple/return-batch";
const cases = inputs as Challenge[];
it("recovers each original missed route from inputs alone", () => {
  for (const i of [4, 20, 26]) {
    const q = cases[i];
    expect(findReturn(q, 1).p).toBeNull();
    expect(Boolean(findReturn(q, 0.25).p)).toBe(i !== 4);
    const answer = recoverReturn(q);
    expect(answer.status).toBe("witness");
    expect(answer.p!.check.agrees).toBe(true);
    expect(answer.p!.clearance.separate).toBe(true);
    if (q.gate) {
      expect(answer.p!.check.centers[1].x).toBeGreaterThanOrEqual(q.gate.left);
      expect(answer.p!.check.centers[1].x).toBeLessThanOrEqual(q.gate.right);
    }
  }
});
it("retains the known positives under interrupted subdivision and checks the shallow controls", () => {
  for (const q of cases) {
    const a = recoverReturn(q);
    expect(a.status).toBe(q.group === "shallow" ? "excluded" : "witness");
    expect(a.proof.boxes).toBeLessThanOrEqual(4096);
    expect(recoverReturn(q, 0).status).toBe("budget");
    if (a.p) expect(recoverReturn(q, a.proof.boxes - 1).status).toBe("budget");
  }
  expect(() => recoverReturn(cases[0], -1)).toThrow();
});
