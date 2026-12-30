import { expect, it } from "vitest";
import { Interval as I } from "../../src/paired/interval";
import { agrees, certify, coverage, envelope } from "../../src/paired/spacing";
import {
  examples,
  restore,
  serialize,
  settings,
  solve,
} from "../../src/paired/trial";
import { original } from "../../src/paired/search";

it("rounds outward for signed multiplication, division, roots and contact", () => {
  const interval = (n: number, m: number) => I.fraction(n).hull(I.fraction(m));
  const thirds = interval(-5, 7).div(interval(3, 9));
  expect(thirds.lowerMicros).toBe(-1666667);
  expect(thirds.upperMicros).toBe(2333334);
  expect(thirds.mul(interval(-4, -2)).lowerMicros).toBe(-9333334);
  expect(interval(-3, -1).div(interval(3, 7)).upperMicros).toBe(-142857);
  expect(interval(0, 0).sqrt()).toEqual(I.fraction(0));
  expect(interval(2, 9).sqrt().lowerMicros).toBe(1414213);
  expect(interval(2, 9).sqrt().upperMicros).toBe(3000000);
  expect(
    I.fraction(2).sqrt().mul(I.fraction(2).sqrt()).hi,
  ).toBeGreaterThanOrEqual(I.fraction(2).hi);
  expect(I.decimal(7.999999).upperMicros).toBe(7999999);
  expect(() => interval(1, 2).div(interval(0, 1))).toThrow();
  expect(() => I.decimal(1.0000001)).toThrow();
});

it("distinguishes a centered exclusion, an allowance exclusion and no wood-clear solution in either pattern", () => {
  const proof = coverage(examples.inside.site);
  expect(proof.centered.jog.upperMicros).toBe(7974627);
  expect(proof.centered.excluded).toBe(true);
  expect(proof.reserve.excluded).toBe(false);
  const rim = coverage(examples.rim.site);
  expect(rim.reserve.jog.upperMicros).toBe(7987280);
  expect(rim.reserve.excluded).toBe(true);
  expect(rim.physical.excluded).toBe(false);
  const hard = coverage(examples.tight.site);
  expect(hard.physical.jog.upperMicros).toBe(7924869);
  expect(hard.physical.excluded).toBe(true);
  expect(coverage(examples.blocked.site).physical.jog.reason).toBe("no-grade");
  expect(coverage(original).physical.direct.excluded).toBe(true);
  expect(coverage(original).centered.jog.excluded).toBe(false);
});
it("refines an unresolved bound and stays open just across the transition", () => {
  const site = { ...examples.tight.site, B: { x: 26.45, diameter: 2.75 } };
  expect(envelope(site, "physical", 16).excluded).toBe(false);
  expect(certify(site, "physical")?.excluded).toBe(true);
  expect(
    certify({ ...site, B: { ...site.B, x: 26.455 } }, "physical"),
  ).toBeNull();
});
it("makes a spacing exclusion independent of the candidate budget and recomputes every result on import", () => {
  const t = solve({ ...settings, site: examples.tight.site, budget: 0 });
  expect(t.query.cutoff).toBe(true);
  expect(t.proof.physical.excluded).toBe(true);
  expect(agrees(original, t.proof)).toBe(false);
  const data = serialize(t);
  expect(restore(data).t.entries).toEqual([]);
  data.spacing.physical.direct.upperMicros = 0;
  expect(() => restore(data)).toThrow();
});
it("keeps every returned witness inside its advertised upper bound", () => {
  for (const { site } of Object.values(examples)) {
    const t = solve({ ...settings, site, policy: "slide" });
    for (const q of t.entries) {
      for (const scope of ["physical", "reserve", "centered"] as const) {
        if (scope !== "physical" && q.status !== "fit") continue;
        if (scope === "centered" && (q.A.x !== site.A.x || q.B.x !== site.B.x))
          continue;
        const box = t.proof[scope][q.cut ? "jog" : "direct"];
        expect(box.excluded).toBe(false);
        expect(box.upperMicros!).toBeGreaterThanOrEqual(1e6 * (8 + q.linkGap));
      }
    }
  }
});
