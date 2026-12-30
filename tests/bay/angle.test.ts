import { it, expect } from "vitest";
import { slide } from "../../src/bay/slide";
import { audit } from "../../src/bay/audit";
import { extremum } from "../../src/bay/ellipse";
import type { Job } from "../../src/bay/model";
const job: Job = {
  grade: 0.375,
  holes: [
    { x: 16, z: 3.25, diameter: 3.5 },
    { x: 32, z: 6.5, diameter: 3.5 },
    { x: 48, z: 3.25, diameter: 3.5 },
  ],
  end: { x: 64, z: 0 },
};
it("fewer bends suffice when the pipe crosses the same three holes obliquely", () => {
  const before = structuredClone(job);
  expect(audit(job, { elbows: 6 }, "pipe").excluded).toBe(true);
  const r = slide(job, { elbows: 4 }, 0.125, true);
  expect(r.plans.length).toBeGreaterThan(0);
  const p = r.plans[0];
  expect(p.headings).toEqual([22.5, 0, -22.5]);
  expect(p.turns).toEqual([22.5, -22.5, -22.5, 22.5]);
  expect(p.trace.error).toBeLessThan(1e-9);
  expect(p.floor).toBeGreaterThan(0.08);
  expect(job).toEqual(before);
});
it("counts both the ellipse and drift at the wood face", () => {
  const d = extremum(0.375, 0, 0.125, 22.5);
  const tilt = Math.hypot(1 / 32, Math.hypot(1, 1 / 32) * (Math.SQRT2 - 1));
  expect(d.upper).toBeCloseTo(1.25 * Math.hypot(1, tilt) + 0.75 * tilt, 12);
  const narrow = {
    ...job,
    holes: job.holes.map((h) => ({ ...h, diameter: 3.25 })),
  };
  expect(slide(narrow, { elbows: 4 }, 0.125, true).plans).toHaveLength(0);
  expect(slide(narrow, { elbows: 4 }, 0, true).plans.length).toBeGreaterThan(0);
});
it("agrees with dense independent 3D face samples for arbitrary offsets", () => {
  for (const theta of [-22.5, 0, 22.5]) {
    for (const offset of [-0.15, -0.05, 0.1]) {
      const dy = -1 / 32,
        dz = Math.sqrt(1 + dy * dy) * Math.tan((theta * Math.PI) / 180),
        u = Math.hypot(dy, dz);
      let maximum = 0;
      const r = 1.25;
      for (const x of [-0.75, 0.75]) {
        for (let i = 0; i < 8192; i++) {
          const t = (2 * Math.PI * i) / 8192;
          const along = (r * Math.cos(t) * Math.sqrt(1 + u * u)) / u,
            perp = (r * Math.sin(t)) / u;
          const y = dy * (along + x) - dz * perp,
            z = dz * (along + x) + dy * perp + offset;
          maximum = Math.max(maximum, Math.hypot(y, z));
        }
      }
      const result = extremum(0.375, offset, 0.125, theta);
      expect(result.upper).toBeGreaterThanOrEqual(maximum - 1e-12);
      expect(result.upper - maximum).toBeLessThan(1e-7);
    }
  }
});
it("independent angular rejection retains every validated four and six bend answer", () => {
  for (const cap of [4, 6]) {
    const result = audit(job, { elbows: cap }, "allowance", true);
    const all = slide(job, { elbows: cap }, 0.125, true);
    const eligible = new Set(result.open.map((p) => JSON.stringify(p)));
    expect(result.excluded).toBe(false);
    expect(all.plans.every((p) => eligible.has(JSON.stringify(p.groups)))).toBe(
      true,
    );
  }
});
