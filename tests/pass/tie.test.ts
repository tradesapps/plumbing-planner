import { it, expect } from "vitest";
import { Vector3 as V } from "three";
import { direct } from "../../src/pass/direct";
import { rollPair, headerSite, head, headPacket } from "../../src/pass/head";
import { terminalParts } from "../../src/pass/tie";
const { site } = headerSite();
const base = direct(site, "inclined", "table", 1, 2.625);
const street = { hand: -1, part: "323", cut: 0 } as const;
it("an open mark does not guarantee a stack fitting at that coordinate", () => {
  const open = head(base, 1.75, -1);
  expect(open.status).toBe("conditional");
  const tied = head(base, 1.75, -1, 1.5, 2.125, true, street);
  expect(tied.status).toBe("blocked");
  expect(tied.fitting!.bend).toBeCloseTo(-0.2002, 4);
  expect(tied.issues).toEqual(["Branch bend outside wall"]);
  expect(() => headPacket(tied)).toThrow();
  expect(head(base, 0, -1, 1.5, 2.125, true, street).issues).toContain(
    "Stack pipe outside wall",
  );
});
it("shows station movement and the direct spigot alternative without disturbing either riser stop", () => {
  const q = head(base, 1.515625, -1, 1.5, 2.125, true, street);
  const hub = head(base, 1.515625, -1, 1.5, 2.125, true, {
    ...street,
    part: "321",
    cut: 1.5,
  });
  expect(q.status).toBe("conditional");
  expect(hub.status).toBe("blocked");
  const t = q.fitting!;
  expect(t.barrel).toBeCloseTo(0.015625, 10);
  expect(t.bend).toBeCloseTo(0.0178, 4);
  expect(t.spigot.distanceTo(t.branchStop)).toBeLessThan(1e-10);
  expect(t.third.distanceTo(t.spigot)).toBeCloseTo(1.88, 10);
  expect(t.above.distanceTo(t.below)).toBeCloseTo(4.38, 10);
  expect(t.join.x).toBeCloseTo(36, 10);
  expect(t.join.z).toBeCloseTo(1.515625, 10);
  expect(headPacket(q).upper.fixed).toEqual([base.t.seat, base.t.end]);
  expect(t.branch.dot(q.out)).toBeCloseTo(Math.SQRT1_2, 10);
  expect(t.branch.y).toBeCloseTo(Math.SQRT1_2, 10);
  expect(hub.fitting!.spigot.distanceTo(hub.fitting!.branchStop)).toBeCloseTo(
    1.5,
    10,
  );
  expect(head(base, 1.984375, -1, 1.5, 2.125, true, street).status).toBe(
    "blocked",
  );
  expect(
    head(base, 1.984375, -1, 1.5, 2.125, true, { ...street, hand: 1 }).status,
  ).toBe("conditional");
});
it("uses independent catalog and BIM sets for both parts", () => {
  const a = terminalParts("print", street),
    b = terminalParts("table", street);
  expect([a.inlet, a.exit, a.w.A, a.w.B, a.w.C]).toEqual([
    1.0625, 1.875, 4.25, 1.03125, 3.375,
  ]);
  expect([b.inlet, b.exit, b.w.A, b.w.B, b.w.C]).toEqual([
    1.13, 1.88, 4.38, 1.06, 3.44,
  ]);
});
it("recovers independently planted four-hand solutions as the bearing changes", () => {
  const k = Math.atan(1 / 48),
    c = Math.SQRT1_2;
  const tilt = Math.acos((1 - Math.sin(k)) / Math.cos(k));
  for (let i = 0; i < 48; i++)
    for (const hand of [1, -1] as const)
      for (const back of [-1, 1] as const) {
        const phi = i * 0.4627,
          origin = new V(i * 3, 12, -i / 2);
        const leg = (sign: number) =>
          new V(
            c * Math.cos(phi + sign * tilt),
            c,
            c * Math.sin(phi + sign * tilt),
          );
        const out = new V(
          Math.cos(k) * Math.cos(phi),
          Math.sin(k),
          Math.cos(k) * Math.sin(phi),
        );
        const d1 = 3.75 + i / 26,
          d2 = 5.32 + i / 43;
        const third = origin
          .clone()
          .addScaledVector(leg(hand), d1)
          .addScaledVector(out, 10 + i);
        const target = third.clone().addScaledVector(leg(back), d2);
        const q = rollPair(origin, target.x, target.z, hand, d1, {
          hand: back,
          spacing: d2,
        });
        expect(
          q.end.distanceTo(third) +
            q.mid.distanceTo(leg(hand)) +
            q.branch.distanceTo(leg(back)),
        ).toBeLessThan(1e-9);
      }
});
