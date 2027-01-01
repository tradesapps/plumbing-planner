import { describe, expect, it } from "vitest";
import { angleDeg, dist, sub, v } from "../src/geom";
import { sizeControl, tryControl } from "../src/forecast/size-controls";
import {
  searchJunctions,
  type Port,
  type Size,
} from "../src/forecast/junctions";
import { sizeRow } from "../src/data/fittings";
import { UPC_703_2 } from "../src/rules";

describe("Load-driven increases", () => {
  it("A and B differ only in load and contain no selected fittings or stations", () => {
    const a = sizeControl("A"),
      b = sizeControl("B");
    expect(a.ports).toEqual(b.ports);
    expect(a.out).toEqual(b.out);
    expect(a.sizing).toEqual({ ...b.sizing, loads: { P: 32, S: 4 } });
    expect(b.sizing.loads).toEqual({ P: 31, S: 4 });
    expect(Object.keys(a.sizing).sort()).toEqual(["largerOutlets", "loads"]);
  });
  it("A carries 36 on the 4-inch outlet, with an earlier #102 and a separate wye", () => {
    const r = tryControl("A");
    const c = r.choices[0];
    expect(c.joins[0]).toMatchObject({ sizes: "4×4×2", part: "601" });
    expect(c.increasers).toHaveLength(1);
    const increase = c.increasers[0];
    expect(increase).toMatchObject({
      part: "102",
      before: 3,
      after: 4,
      run: "P",
      length: 4.1875,
    });
    expect(increase.station).toBeCloseTo(35.75831633, 7);
    expect(increase.first).toBe(2.09375);
    expect(increase.last).toBeCloseTo(
      dist(v(0, 3, 0), c.joins[0].point) - 6.5 - 2.09375,
      10,
    );
    expect(c.legs.map((e) => [e.size, e.dfu])).toEqual([
      [3, 32],
      [4, 32],
      [2, 4],
      [4, 36],
    ]);
    expect(c.yellow).toBe(false);
    expect(r.choices.every((choice) => choice.joins[0].outlet === 4)).toBe(
      true,
    );
  });
  it("B uses one 3-inch barrel without enlarging a feasible run", () => {
    const c = tryControl("B").choices[0];
    expect(c.increasers).toEqual([]);
    expect(c.joins[0].sizes).toBe("3×3×2");
    expect(c.legs.at(-1)).toMatchObject({ size: 3, dfu: 35 });
  });
  it("C prefers one integrated wye even with a separate upstream increase available", () => {
    const r = tryControl("C");
    const c = r.choices[0];
    expect(c.fittingCount).toBe(1);
    expect(c.increasers).toEqual([]);
    expect(c.joins[0]).toMatchObject({ part: "601", sizes: "2×1.5×1.5" });
    const alt = tryControl("C", false).choices[0];
    expect(r.choices).toContainEqual(alt);
    expect(alt.fittingCount).toBe(2);
    expect(alt.increasers[0]).toMatchObject({
      before: 1.5,
      after: 2,
      run: "P",
    });
    expect(alt.joins[0]).toMatchObject({
      sizes: "2×2×1.5",
      point: c.joins[0].point,
    });
    expect(alt.inches).toBe(c.inches);
    expect(alt.increasers[0].station).toBeCloseTo(18.67598908, 7);
  });
  it("checks loads and nondecreasing sizes on both paths through every alternative", () => {
    for (const id of ["A", "B", "C"] as const) {
      const { ports, out, sizing } = sizeControl(id);
      for (const c of tryControl(id).choices) {
        for (const e of c.legs) {
          expect(e.dfu).toBe(e.feeds.reduce((n, p) => n + sizing.loads[p], 0));
          expect(e.dfu).toBeLessThanOrEqual(UPC_703_2.horizontalDfu[e.size]);
          expect(e.grade!).toBeGreaterThanOrEqual(0.25 - 1e-9);
          expect(dist(e.a, e.b) + 1e-9).toBeGreaterThanOrEqual(e.start + e.end);
        }
        for (const p of ports) {
          let name = p.id,
            last = p.size;
          while (name !== out.id) {
            const e = c.legs.find((k) => k.from === name)!;
            expect(e.size).toBeGreaterThanOrEqual(last);
            last = e.size;
            name = e.to;
          }
        }
        const j = c.joins[0],
          branch = c.legs.find((e) => e.to === "@S" && e.run === "S")!,
          exit = c.legs.find((e) => e.from === "@S")!;
        expect(
          angleDeg(sub(j.point, branch.a), sub(exit.b, j.point)),
        ).toBeCloseTo(45, 9);
      }
    }
  });
  it("refuses an overloaded source, fixed small receiver and unaccounted loads", () => {
    const { ports, out, sizing } = sizeControl("A");
    expect(
      searchJunctions(ports, out, { sizing: { loads: sizing.loads } }).choices,
    ).toEqual([]);
    sizing.loads.S = 9;
    expect(searchJunctions(ports, out, { sizing }).choices).toEqual([]);
    for (const loads of [
      { P: 1 },
      { P: 1, S: -1 },
      { P: NaN, S: 1 },
      { P: 1, S: 2, X: 1 },
    ] as Record<string, number>[])
      expect(() => searchJunctions(ports, out, { sizing: { loads } })).toThrow(
        /inlet load/,
      );
  });
  it("recomputes the load after two independent joins and only increases where needed", () => {
    const { ports, out, sizing } = sizeControl("B");
    ports.push({ id: "T", point: v(95, 3, -20), size: 2 });
    sizing.loads.T = 1;
    const c = searchJunctions(ports, out, { sizing, trunkOnly: true })
      .choices[0];
    expect(c.legs.at(-1)?.dfu).toBe(36);
    expect(c.legs.at(-1)?.feeds).toEqual(["P", "S", "T"]);
    expect(c.increasers).toHaveLength(1);
    expect(c.increasers[0].from).toBe("@S");
    expect(c.increasers[0].to).toBe("@T");
    expect(c.joins.map((j) => j.outlet)).toEqual([3, 4]);
  });
});
describe("Straight transitions and grade", () => {
  function pipe(start: Size, finish: Size, grade: number, length = 120) {
    const dz = length / Math.hypot(1, grade / 12);
    const p: Port = { id: "p", size: start, point: v(0, (dz * grade) / 12, 0) },
      q: Port = { id: "q", size: finish, point: v(0, 0, dz) };
    return searchJunctions([p], q, {
      sizing: { loads: { p: 1 } },
      allowEighth: true,
    }).choices;
  }
  it("blocks downstream reductions and checks the full increaser length", () => {
    expect(pipe(4, 3, 0.25)).toHaveLength(0);
    expect(pipe(3, 4, 0.25, 4.18749)).toHaveLength(0);
    expect(pipe(3, 4, 0.25, 4.1875)).toHaveLength(1);
    expect(pipe(3, 4, 0.25)[0].legs.map((l) => l.size)).toEqual([3, 4]);
    expect(pipe(1.5, 4, 0.25)).toHaveLength(0); // no direct #102 row
  });
  it("does not kink a coaxial increaser to give the smaller segment an eighth", () => {
    expect(pipe(3, 4, 0.125)).toHaveLength(0);
    expect(pipe(4, 4, 0.125)[0].yellow).toBe(true);
    expect(pipe(4, 4, 0.1249)).toHaveLength(0);
  });
  it("allows mixed grades at the actual turn, never lending grade to a smaller inlet", () => {
    const { ports, out, sizing } = sizeControl("A");
    ports[0].size = out.size = 4;
    ports[0].point.y = 1.5;
    ports[0].axis = out.axis = v(144, -1.5, 0);
    delete sizing.largerOutlets;
    const run = () =>
      searchJunctions(ports, out, { sizing, allowEighth: true }).choices;
    expect(run()[0].legs.map((l) => [l.size, l.yellow])).toEqual([
      [4, true],
      [2, false],
      [4, true],
    ]);
    ports[1].point.y = 1.2;
    expect(run()).toHaveLength(0);
  });
  it("distinguishes full body lengths and asymmetric wye ports", () => {
    expect(sizeRow("increaser", "1.5x2", "ABS")).toMatchObject({
      overall: 2.09375,
      gap: 0.625,
    });
    expect(sizeRow("wye-reducing", "2x1.5x1.5", "ABS")).toMatchObject({
      runUp: 3.03125,
      runDown: 0.34375,
      branch: 3.375,
    });
    expect(sizeRow("wye-reducing", "2x1.5", "ABS")?.runUp).toBe(4.25);
    expect(sizeRow("wye-reducing", "4x3x2", "ABS")).toBeNull();
  });
});
