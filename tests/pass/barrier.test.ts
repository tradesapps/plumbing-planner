import { it, describe, expect } from "vitest";
import { barrier } from "../../src/pass/barrier";
import { solveTandem } from "../../src/pass/tandem";
describe("uncut inside run", () => {
  it("allows overshoot before excluding a separate upstream connection", () => {
    const r = barrier(134);
    expect(r.before).toBe("barrier");
    expect(r.after).toBe("spacing");
    expect(r.bounds.extra).toBeCloseTo(2.47597401, 7);
    expect(r.bounds.depthSpread).toBeCloseTo(0.29675434, 7);
    expect(r.bounds.shortage).toBeCloseTo(0.3778301, 7);
  });
  it("reserves travel across the bays as well as along them", () => {
    const r = barrier(134, 0.125);
    expect(r.bounds.zOnly).toBeGreaterThan(8);
    expect(r.bounds.extra).toBeLessThan(6);
    expect(r.closed).toBe(true);
    expect(barrier(134, 0.25).closed).toBe(false);
    expect(barrier(134, 0, 0.25).before).toBe("open");
  });
  it("never rejects a recovered separate A path", () => {
    for (let b = 90; b <= 141; b += 0.5) {
      const p = solveTandem({ a: 120, b }, "b");
      if (p.result) {
        expect(barrier(b).after).toBe("open");
        expect(barrier(b).closed).toBe(false);
      }
    }
  });
  it("leaves exact socket contact undecided and excludes only one side on short travel", () => {
    const z = 144 - 10.38 / Math.hypot(1, 1 / 48);
    expect(barrier(z).after).toBe("open");
    expect(barrier(z + 0.001).after).toBe("spacing");
    expect(barrier(90).before).toBe("grade");
    expect(barrier(90).closed).toBe(false);
  });
});
