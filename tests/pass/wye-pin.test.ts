import { it, expect } from "vitest";
import { branchStudy } from "../../src/pass/fixed-b";
import {
  pinComparison,
  pinnedPacket,
  pinFor,
  solvePin,
} from "../../src/pass/wye-pin";
const study = branchStudy();
it("distinguishes a fixed center from a pinned wye", () => {
  const { a, b, rotation, displacement } = pinComparison(study, true);
  expect(a.row.status).toBe("collision");
  expect(b.row.status).toBe("conditional");
  expect(a.pin.center.distanceTo(b.pin.center)).toBeLessThan(1e-10);
  expect(a.row.over.pipes).toEqual(b.row.over.pipes);
  expect(displacement).toBeCloseTo(0.005989624066, 10);
  expect(rotation).toBeCloseTo(-0.14108436, 7);
  expect(() => pinnedPacket(true, "a")).toThrow();
  expect(pinnedPacket(true, "b").pins.wye).toEqual(b.pin);
  expect(pinnedPacket(false, "a").pins.wye).toEqual(a.pin);
});
it("recovers both port frames from bearing and stop alone across all height and pitch samples", () => {
  for (const { fixed: f } of study.marks) {
    for (const trial of study.pitches(f.shift, true).options) {
      const v = solvePin(study, pinFor(trial), true);
      expect(v.ratio).toBeLessThan(v.floor);
      expect(v.rise).toBeCloseTo(trial.pitch, 10);
      expect(v.cut).toBeCloseTo(trial.cut, 10);
      expect(v.residual).toBeLessThan(1e-10);
      expect(v.row.status).toBe(trial.status);
    }
  }
});
it("will not treat an arbitrary side stop or an open mirror as solved", () => {
  const a = pinFor(study.at(0, true));
  a.stop.z += 0.001;
  expect(() => solvePin(study, a, true)).toThrow("rigid");
  const b = pinFor(study.at(0, true));
  b.axis.set(Math.cos(-0.4), 1, Math.sin(-0.4)).normalize();
  b.stop.copy(b.center).addScaledVector(b.axis, -3.44);
  expect(() => solvePin(study, b, true)).toThrow("Mirror");
});
