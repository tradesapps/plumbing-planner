import { expect, it } from "vitest";
import { plumb, plumbBound, plumbPacket, initial } from "../../src/pass/plumb";
import { demo } from "../../src/pass/receiver";
import { Vector3 as V } from "three";

it("excludes large-angle downhill inlet chains only within the stated depth model", () => {
  const r = demo();
  for (const source of ["print", "table"] as const) {
    const a = plumbBound(r, source);
    expect(a.excluded).toBe(true);
    expect(a.loss).toBeCloseTo(source === "print" ? 0.06155087 : 0.19152267, 7);
    expect(plumbBound(r, source, 0, a.maxRadius - 0.001).excluded).toBe(false);
    expect(plumbBound(r, source, 0, a.maxRadius + 0.001).excluded).toBe(true);
  }
  r.section.joistDepth = 11.25;
  expect(plumbBound(r, "print").excluded).toBe(false);
});
it("closes either hand and both main directions through two direct socket joins", () => {
  for (const sign of [1, -1] as const)
    for (const hand of [1, -1])
      for (const side of [-1, 1] as const)
        for (const source of ["print", "table"] as const)
          for (const fraction of [0, 0.5, 1]) {
            const r = demo();
            if (sign === -1) {
              r.main.sign = -1;
              r.fixtureZ = 114;
              r.boresZ = 114;
            }
            r.main.x *= hand;
            r.section.extent.main *= hand;
            r.section.extent.shower *= hand;
            for (const h of r.section.gates) h.x *= hand;
            const a = plumb(r, { ...initial, side, source, fraction });
            expect(a.status).toBe("preference");
            expect(a.lip).toBeGreaterThan(0.2);
            expect(a.gap).toBe(0.0625);
            expect(a.base.body.lower).toBeGreaterThan(0.24);
            expect(a.error).toBeLessThan(1e-9);
            expect(Math.sign(a.shift.x)).toBe(hand * side);
            const down = new V(0, -1, 0);
            const link = a.second.clone().sub(a.first);
            expect(link.length()).toBeCloseTo(a.A + a.B, 10);
            expect(link.angleTo(down)).toBeCloseTo(Math.PI / 8, 10);
            expect(link.angleTo(a.k)).toBeCloseTo(Math.PI / 8, 10);
            expect(
              a.start.clone().sub(a.shower).normalize().distanceTo(down),
            ).toBeLessThan(1e-9);
            expect(a.second.distanceTo(a.base.trial.inletStop)).toBeCloseTo(
              1.5,
              10,
            );
            expect(plumbPacket(a).exception).toBe(true);
          }
});
it("keeps all conflicts separate from the explicit part preference", () => {
  const r = demo();
  expect(plumb(r, { ...initial, header: true }).status).toBe("header");
  expect(plumb(r, { ...initial, hole: 2.4 }).status).toBe("allowance");
  expect(plumb(r, { ...initial, hole: 2.3 }).status).toBe("wood");
  expect(plumb(r, { ...initial, pitch: 0.25 }).status).toBe("height");
  const high = plumb(r, { ...initial, pitch: 0.625 });
  expect(high.status).toBe("lip");
  expect(() => plumbPacket(high)).toThrow();
  r.section.limits.smallBends = true;
  const a = plumb(r, initial);
  expect(a.status).toBe("trial");
  expect(plumbPacket(a).exception).toBe(false);
});
