import { describe, it, expect } from "vitest";
import { v, angleDeg, sub, dist } from "../src/geom";
import { searchJunctions, type Port } from "../src/forecast/junctions";
function setup(run = 120, grade = 0.125) {
  const fall = (grade * run) / 12,
    axis = v(0, -fall, run);
  const ports: Port[] = [
    { id: "T", size: 4, point: v(0, fall, 0), axis },
    { id: "B", size: 2, point: v(32, 4, 8) },
    { id: "C", size: 2, point: v(50, 6, 25) },
  ];
  const out: Port = { id: "D", size: 4, point: v(0, 0, run), axis };
  return { ports, out };
}
describe("Unspecified junctions", () => {
  it("finds a shorter shared run and counts each endpoint once", () => {
    const { ports, out } = setup();
    const { choices } = searchJunctions(ports, out, { allowEighth: true });
    expect(choices).toHaveLength(2);
    const [best, direct] = choices;
    expect(best.inches).toBeLessThan(direct.inches);
    expect(best.joins.map((j) => j.part)).toEqual(["601", "600"]);
    expect(best.legs.find((l) => l.to === "D")?.feeds).toEqual(["T", "B", "C"]);
    expect(best.legs.find((l) => l.from === "@C")?.feeds).toEqual(["B", "C"]);
    for (const leg of best.legs) {
      expect(leg.yellow).toBe(leg.size === 4);
      expect(leg.grade!).toBeGreaterThanOrEqual(
        (leg.yellow ? 0.125 : 0.25) - 1e-9,
      );
      expect(dist(leg.a, leg.b)).toBeGreaterThanOrEqual(leg.start + leg.end);
    }
    for (const j of best.joins) {
      const parent = best.legs.find((l) => l.from === "@" + j.child)!;
      const child = best.legs.find(
        (l) => l.to === "@" + j.child && l.run === j.child,
      )!;
      expect(
        angleDeg(sub(parent.b, parent.a), sub(child.b, child.a)),
      ).toBeCloseTo(45, 9);
    }
  });
  it("can need the side run even with ample fall", () => {
    const { ports, out } = setup(72, 0.25);
    expect(
      searchJunctions(ports, out, { trunkOnly: true }).choices,
    ).toHaveLength(0);
    const { choices } = searchJunctions(ports.reverse(), out);
    expect(choices).toHaveLength(1);
    expect(choices[0].yellow).toBe(false);
  });
  it("keeps the 4 inch trial opt-in and never loans grade to a small branch", () => {
    const { ports, out } = setup();
    expect(searchJunctions(ports, out).choices).toHaveLength(0);
    ports[2].point.y = 0.25;
    expect(
      searchJunctions(ports, out, { allowEighth: true }).choices,
    ).toHaveLength(0);
    const low = setup(120, 0.1249);
    expect(
      searchJunctions(low.ports, low.out, { allowEighth: true }).choices,
    ).toHaveLength(0);
  });
  it("keeps locked directions and hub spacing", () => {
    const { ports, out } = setup(120, 0.25);
    ports[2].axis = v(1, 0, 0);
    expect(searchJunctions(ports, out).choices).toHaveLength(0);
    delete ports[2].axis;
    ports[2].point = v(-32, 4, 10);
    expect(searchJunctions(ports, out).choices).toHaveLength(0);
    ports[2].point.z = 40;
    expect(searchJunctions(ports, out).choices).toHaveLength(1);
    out.axis = v(0, 1, 0);
    expect(searchJunctions(ports, out).choices).toHaveLength(0);
  });
  it("rejects aliasing and a sixth inlet", () => {
    const { ports, out } = setup();
    expect(() => searchJunctions([...ports, out], out)).toThrow();
    expect(() =>
      searchJunctions(
        [...ports, ...ports.map((p) => ({ ...p, id: "2" + p.id }))],
        out,
      ),
    ).toThrow();
  });
});
