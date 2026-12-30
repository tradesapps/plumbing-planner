import { it, expect } from "vitest";
import { Vector3 as V } from "three";
import { direct } from "../../src/pass/direct";
import { head, headPacket, headerSite, rollPair } from "../../src/pass/head";
const { site, station } = headerSite();
const base = direct(site, "inclined", "table", 1, 2.625);
it("keeps both riser ends and finds the other hand inside the same 3½ inch wall", () => {
  const before = base.t.seat.clone(),
    end = base.t.end.clone();
  const q = head(base, station, 1),
    r = head(base, station, -1);
  expect(q.issues).toContain("Bend outside wall");
  expect(q.edge).toBeCloseTo(-0.4287, 4);
  expect(r.status).toBe("conditional");
  expect(r.edge).toBeCloseTo(0.0602, 4);
  expect(r.hits).toHaveLength(3);
  expect(r.hits[0].physical).toBeCloseTo(1.9318, 4);
  expect(r.hits[0].target).toBeCloseTo(2.0568, 4);
  expect(r.hits.every((h) => h.wood > 0)).toBe(true);
  expect(headPacket(r).upper.fixed).toEqual([before, end]);
  expect(() => headPacket(q)).toThrow();
  expect(r.end.x).toBeCloseTo(site.low.wall.stackX, 10);
  expect(r.end.z).toBeCloseTo(station, 10);
  expect(r.end.y).toBeCloseTo(q.end.y, 10);
});
it("reports three distinct drilling results and never grants permission", () => {
  expect(head(base, station, -1, 1.5, 1.875).issues).toContain(
    "Pipe hits wood",
  );
  expect(head(base, station, -1, 1.5, 2).status).toBe("allowance");
  expect(head(base, station, -1, 1.5, 2.125).status).toBe("conditional");
  expect(head(base, station, -1, 1.5, 2.125, false).issues).toEqual([
    "New holes disabled",
  ]);
});
it("keeps a face target at the face and separates pipe exit from stud clearance", () => {
  const a = head(base, 0, -1);
  expect(a.end.z).toBeCloseTo(0, 10);
  expect(a.edge).toBeGreaterThan(0);
  expect(a.terminal).toBeLessThan(-0.94);
  expect(a.issues).toEqual(["Pipe outside wall", "Opening breaks edge"]);
});
it("recovers hidden rolled headings and cuts all the way around the wall", () => {
  const k = Math.atan(1 / 48),
    cos = Math.SQRT1_2;
  const tilt = Math.acos((1 - Math.sin(k)) / Math.cos(k));
  for (const i of Array.from({ length: 64 }, (_, i) => i))
    for (const hand of [-1, 1] as const) {
      const angle = ((i + 0.357) * Math.PI) / 32;
      const up = new V(0, 1, 0),
        p = new V(17.4, -0.7, 1.87);
      const mid = new V(
        cos * Math.cos(angle + hand * tilt),
        cos,
        cos * Math.sin(angle + hand * tilt),
      );
      const out = new V(
        Math.cos(k) * Math.cos(angle),
        Math.sin(k),
        Math.cos(k) * Math.sin(angle),
      );
      const link = 3.75 + i / 11,
        run = 5 + i / 2;
      const target = p
        .clone()
        .addScaledVector(mid, link)
        .addScaledVector(out, run);
      const a = rollPair(p, target.x, target.z, hand, link);
      expect(a.reach).toBeCloseTo(run, 9);
      expect(
        a.mid.distanceTo(mid) +
          a.out.distanceTo(out) +
          a.end.distanceTo(target),
      ).toBeLessThan(1e-9);
      expect(a.mid.dot(up)).toBeCloseTo(cos, 10);
      expect(a.mid.dot(out)).toBeCloseTo(cos, 10);
    }
});
it("rejects an impossible sideways step or overlapping sockets", () => {
  expect(() => rollPair(new V(), 0.01, 0, 1, 4)).toThrow();
  expect(() => head(base, station, -1, 1.25)).toThrow();
});
