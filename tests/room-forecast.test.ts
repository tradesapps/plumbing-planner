import { describe, expect, it } from "vitest";
import { forecast, proxy, fromSaved } from "../src/forecast/rooms";
import { drainPath } from "../src/grade";

// Independent fixture for the horizontal receiver. No installed answer.
const job = {
  joistSpacingIn: 16,
  studSpacingIn: 16,
  joistKind: "2x10",
  studKind: "2x4",
  studOffset: "0",
  drainOrientation: "horizontal",
  drainDir: "+Y",
  joistRun: "perpendicular",
  slopeInPerFt: 0.25,
  drainSize: 3,
  material: "ABS",
  fixtures: [
    { kind: "water-closet", outlet: "floor", x: '56"', y: '14"', z: "0" },
    { kind: "lavatory", outlet: "wall", x: '68"', y: "0", z: '21"' },
  ],
  joistOffset: '-2"',
  subfloorLayerIn: 0.75,
  subfloorLayers: 1,
  holes: [{ member: "joist", which: "4", diameter: "2.25" }],
  wallLength: '128"',
  joistExtent: '128"',
  drainX: '56"',
  drainY: '65"',
  drainFromJoist: '-5.75"',
  drainLength: '128"',
};
const other = fromSaved({ job, runs: [{ solver: "ignore me" }] });
describe("16 inch OC forecasts", () => {
  it("rejects incompatible or unsafe framing assumptions", () => {
    for (const field of ["studSpacingIn", "joistSpacingIn"])
      expect(() => fromSaved({ job: { ...job, [field]: 24 } })).toThrow();
    expect(() => forecast({ ...proxy, width: Infinity }, "side")).toThrow();
    expect(() => fromSaved({ job: { ...job, drainX: '59"' } })).toThrow();
  });
  it("uses member index, keeps both receiver ends and exposes the extra end run", () => {
    const c = forecast(other, "swap");
    expect(c.wc.crossings).toEqual([{ x: 62, opening: 2.25 }]);
    expect(c.outside).toBe(3);
    expect(c.main[0].a).toMatchObject({ x: 56, z: 65, y: -6.5 });
    expect(c.main[1].b.z).toBe(193);
    expect(c.wc.points.at(-1)).toMatchObject({ x: 56, z: 65, y: -6.5 });
    expect(c.wc.maxEndRun).toBeCloseTo(
      ((6.5 - 0.75 - 3.09375) * 48 - 14 - 12 - 65 + 6 * (2 - Math.SQRT2)) / 2,
    );
    expect(c.lav.entry.y).toBe(21);
    expect(c.lav.points.at(-1)?.part).toBe("601");
  });
  it("keeps the fixture setback and changes the lateral station only", () => {
    const c = forecast(proxy, "swap");
    expect(c.wc.points[0]).toMatchObject({ x: 64, z: 16, y: 0 });
    expect(c.lav.points[0]).toMatchObject({ x: 40, y: 17.5 });
    expect(c.lav.entry.y).toBe(17.25);
    expect(c.below).toBe(5.75);
    expect(c.wc.crossings).toEqual([{ x: 52, opening: 0 }]);
    expect(c.main[0]).toMatchObject({
      slope: null,
      a: { part: "401" },
      b: { part: "400", y: -14 },
    });
  });
  it("moves the same vanity onto two walls without moving the toilet", () => {
    for (const s of [proxy, other]) {
      const a = forecast(s, "side"),
        b = forecast(s, "opposite");
      expect(a.lav.entry.x).toBe(1.75);
      expect(b.lav.entry.z).toBe(s.depth - 1.75);
      expect(a.wc).toEqual(b.wc);
      expect(a.lav.faceY - a.lav.entry.y).toBeCloseTo(1.75 / 48);
      expect(b.lav.bores.length).toBe(s.main ? 0 : 10);
      expect(a.lav.tightestBore).toBeCloseTo(0.0029053, 7);
      if (s.main) {
        expect(a.lav.entry.y).toBe(21);
        expect(b.lav.entry.y).toBe(21);
        expect(b.lav.tee.y).toBe(21 - 6 / 48);
        expect(b.lav.points.at(-1)).toMatchObject({
          x: 56,
          z: 126.25,
          part: "502",
        });
      } else {
        expect(a.lav.bores.length).toBe(5);
        expect(a.lav.legs[3].gap).toBeCloseTo(
          a.lav.tee.y - 12 - 1.71875 - 2.75,
        );
      }
    }
  });
  for (const k of ["swap", "side", "opposite"] as const) {
    it(
      k +
        " checks each pitched and plumb section, including the receiving line",
      () => {
        for (const s of [other, proxy]) {
          const c = forecast(s, k);
          for (const l of [...c.wc.legs, ...c.lav.legs, ...c.main]) {
            if (l.run) expect(l.fall).toBeCloseTo(l.run / 48, 10);
            else expect(l.fall).toBeGreaterThan(0);
            if (l.gap != null) expect(l.gap).toBeGreaterThan(0);
          }
          const path = c.lav.points.map((p) => ({ ...p }));
          path[1].y = path[0].y + 0.125;
          expect(drainPath(path, 0.25)).toMatchObject({
            ok: false,
            section: 1,
          });
        }
      },
    );
  }
});
