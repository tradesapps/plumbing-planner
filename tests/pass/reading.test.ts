import { expect, it } from "vitest";
import { measurements, reading } from "../../src/pass/reading";
import { faces } from "../../src/pass/fixed-posts";

it("finds two equal-precision readings with opposite answers on the same third hole", () => {
  const q = reading(measurements[1], false, 1 / 32);
  expect(q.status).toBe("flips");
  expect(q.success!.error).toBe(3 / 32);
  expect(q.failure!.error).toBe(1 / 8);
  expect(q.failure!.trial.open).toBe(0);
  expect(reading(measurements[1], true, 1 / 32).status).toBe("excluded");
});
it("never turns a relaxed opening into a route", () => {
  const q = reading(measurements[2], false, 1 / 32);
  expect(q.status).toBe("flips");
  expect(q.favorable!.status).toBe("possible");
  expect(q.favorable!.witness).toBeNull();
  expect(q.nominal.witness).toBeNull();
  expect(q.example!.lastError).toBe(3 / 32);
  expect(reading(measurements[2], false, 1 / 64).status).toBe("excluded");
});
it("does not confuse different per-reading answers with one robust cut", () => {
  const q = reading(measurements[0], true, 1 / 32);
  expect(q.status).toBe("unresolved");
  expect(q.sources.every((a) => a.trial.witness)).toBe(true);
  expect(q.robust.status).toBe("excluded");
  expect(reading(measurements[0], true, 1 / 64).status).toBe("stable");
  expect(reading(measurements[1], false, 1 / 32, 0).status).toBe("unresolved");
});
it("checks independent center translations with both faces moved together", () => {
  const q = reading(measurements[0], false, 1 / 16);
  expect(q.status).toBe("stable");
  const a = q.robust.witness!.fixed;
  for (const post of a.hits)
    for (let step = 0; step < 36; step++) {
      const t = (step * Math.PI) / 18;
      const center = post.p.clone();
      center.y += q.radius * Math.cos(t);
      center.z += q.radius * Math.sin(t);
      const both = faces(a.seat, a.out, center, 1.5, a.diameter);
      for (const f of both)
        expect(f.gap).toBeGreaterThanOrEqual(q.gap! - q.radius - 1e-10);
    }
});
