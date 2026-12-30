import { it, expect } from "vitest";
import {
  direct,
  directSite,
  directPacket,
  gradeAngle,
} from "../../src/pass/direct";
import { inspectBore } from "../../src/shower/opening";
import { armFrame } from "../../src/pass/roll-screen";
const site = directSite();
it("blocks square plus plumb instead of absorbing grade at a joint", () => {
  const a = direct(site, "square");
  expect(a.miss).toBeCloseTo(1.1934894, 6);
  expect(a.pass).toBe(false);
  expect(() => directPacket(a)).toThrow();
});
it("distinguishes the two ways to provide pitch at the same shower", () => {
  for (const source of ["table", "print"] as const) {
    const a = direct(site, "inclined", source),
      b = direct(site, "pitched", source);
    expect(a.pass && b.pass).toBe(true);
    expect(a.offVertical).toEqual(gradeAngle);
    expect(a.h.k.dot(a.h.w)).toBeCloseTo(0, 12);
    expect(b.h.k.y).toBe(-1);
    expect(b.h.k.dot(b.h.w)).toBeCloseTo(
      Math.sin((gradeAngle * Math.PI) / 180),
      12,
    );
    for (const q of [a, b]) {
      expect(q.h.residual).toBeLessThan(1e-8);
      expect(
        q.h.shower
          .clone()
          .addScaledVector(q.h.k, q.h.drop)
          .distanceTo(q.h.inlet),
      ).toBeLessThan(1e-8);
      expect(q.h.up.dot(q.h.w)).toBeCloseTo(0, 12);
      expect(q.t.e.name).toBe("321");
      expect(directPacket(q).inletMode).toBe(q.mount);
      expect(() => armFrame(q.h)).toThrow();
    }
  }
});
it("uses both horizontal sections of a plumb deck opening", () => {
  const a = direct(site, "inclined");
  const { shower, settings, k } = a.h;
  const hole = inspectBore(
    {
      id: "deck",
      center: shower.clone().setY(settings.deck / 2),
      diameterIn: settings.hole,
    },
    settings.deck,
    shower,
    k,
    2.375,
    0.125,
  );
  expect(a.h.physicalHole).toBeCloseTo(hole.physical, 12);
  expect(a.h.targetHole).toBeCloseTo(hole.required, 12);
  expect(a.t.trial.status).toBe("allowance");
  expect(direct(site, "inclined", "table", 1, 2.625).t.trial.status).toBe(
    "conditional",
  );
  expect(direct(site, "inclined", "table", 1, 2.375).pass).toBe(false);
  expect(direct(site, "pitched").t.trial.status).toBe("conditional");
});
it("retains the earlier pair as an explicit exception", () => {
  const a = direct(site, "pair");
  expect(a.pass).toBe(true);
  expect(a.h.middle.y).toBeCloseTo(-Math.cos(Math.PI / 8), 12);
  expect(a.h.first.distanceTo(a.h.second)).toBeCloseTo(2.19, 11);
  expect(direct(site, "inclined", "table", -1).pass).toBe(false);
});
