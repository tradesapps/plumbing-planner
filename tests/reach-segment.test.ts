import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { position, segment } from "../src/reach/segment";
import { land } from "../src/reach/land";
import { fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
it("recovers two separated stretches with both exposure bounds", () => {
  const s = fresh(),
    line = segment(s, [7, -8, -10], [7, 12, -10]);
  expect(line.spans.length).toBe(2);
  const a = Math.SQRT1_2,
    x = Math.PI / 12;
  for (const [j, d] of line.spans.flat().entries()) {
    const y = d - 8;
    const parallel = (7 * Math.cos(x) + y * Math.sin(x) + 7.75) * a;
    const radial = Math.sqrt(49 + y * y + 7.75 ** 2 - parallel ** 2);
    if (j === 0 || j === 3) expect(parallel - radial).toBeCloseTo(4.5, 8);
    else expect(radial / a - 2.25).toBeCloseTo(0.25, 8);
  }
  for (let j = 0; j <= 200; j++) {
    const x = j / 10;
    expect(!!land(s, position(line, x)).fit).toBe(
      line.spans.some(([l, h]) => x >= l && x <= h),
    );
  }
});
it("isolates contacts with a pinned connector and a crossing of an installed outlet", () => {
  const s = fresh();
  const line = segment(s, [7, -8, -10], [7, 12, -10]);
  const p = land(s, position(line, 6)).fit!.pose;
  s.pose = p;
  s.locks.pipe = "pin";
  const fixed = segment(s, line.start, line.end);
  expect(fixed.spans.every(([a, b]) => a === b)).toBe(true);
  expect(fixed.spans.some(([a]) => Math.abs(a - 6) < 1e-7)).toBe(true);
  s.locks.tail = "installed";
  const installed = segment(s, line.start, line.end);
  expect(installed.spans.length).toBe(1);
  expect(installed.spans[0][0]).toBeCloseTo(6, 7);
});
it("recovers an outlet ray even when every bend is fixed", () => {
  const s = fresh();
  s.locks.last = "installed";
  const p = replay(s.pose);
  const a = new V(...p.slice(0, 3)),
    b = new V(...p.slice(3));
  const line = segment(
    s,
    a.toArray(),
    a.clone().addScaledVector(b, 40).toArray(),
  );
  expect(line.spans.length).toBe(1);
  expect(line.spans[0][0]).toBeCloseTo(0.25, 9);
  expect(line.spans[0][1]).toBeCloseTo(36, 9);
});
it("detects a sub-0.001 inch slice across the outer radius and flags tangency", () => {
  const s = fresh();
  s.pose.roll = 0;
  // Place the center of the line 10.5 inches along the connector ray,
  // and 38.25 inches along the rolled outlet axis.
  const center = (38.25 * Math.SQRT1_2 + 10.5) * Math.SQRT1_2;
  function slice(delta: number) {
    const x = center + (38.25 * Math.SQRT1_2 - delta) * Math.SQRT1_2;
    const z = -2.25 - center + (38.25 * Math.SQRT1_2 - delta) * Math.SQRT1_2;
    return segment(s, [x, -3.123, z], [x, 4, z]);
  }
  const r = slice(1e-9);
  expect(r.spans).toHaveLength(1);
  const [lo, hi] = r.spans[0];
  expect(hi - lo).toBeGreaterThan(0.0004);
  expect(hi - lo).toBeLessThan(0.001);
  expect((lo + hi) / 2).toBeCloseTo(3.123, 8);
  const touch = slice(0);
  expect(touch.unresolved).toBe(true);
  expect(touch.spans.length).toBeGreaterThan(0);
});
it("rejects a point instead of a segment", () => {
  expect(() => segment(fresh(), [1, 2, 3], [1, 2, 3])).toThrow();
});
for (const [j, w] of witnesses.entries())
  it("includes independently planted station " + j, () => {
    const s = fresh();
    s.pose = {
      ...s.pose,
      angle: w.angle as 22.5 | 45,
      roll: w.roll,
      trap: w.trap,
      lead: w.trap === null ? null : 1,
    };
    const p = replay(w),
      xyz = p.slice(0, 3).map((x, i) => x + 3 * p[i + 3]);
    const line = segment(
      s,
      xyz.map((x) => x - 2),
      xyz.map((x) => x + 2),
    );
    expect(
      line.spans.some(([l, h]) => l <= Math.sqrt(12) && h >= Math.sqrt(12)),
    ).toBe(true);
  });
