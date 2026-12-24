import { expect, it } from "vitest";
import { ventSizes } from "../src/lane3/vent-sizing";
import type { SharedFixtureInput, SharedSegmentTopology } from "../src/lane3/shared-segment-topologies";

const fixture = (kind: SharedFixtureInput["kind"], id: string): SharedFixtureInput =>
  ({ id, kind, floodRimElevationIn: 36, drainOutlet: { x: 0, y: 0, z: 0 } });

it("counts each wet load once and sizes header segments on either side of a stack", () => {
  const fixtures = [fixture("lavatory", "sink"), fixture("shower", "bath"), fixture("water-closet", "wc"),
    fixture("clothes-washer", "machine")];
  const order: SharedSegmentTopology = { id: "test", junctionOrder: fixtures.map(f => f.id),
    ventModes: { sink: "dry", bath: "wet", wc: "wet", machine: "dry" } };
  const sizes = () => ventSizes(new Map(fixtures.map(f => [f.id, f])), order)!;
  const nodes = ["machine", "stack", "sink"].map(id => ({ id, kind: id === "stack" ? "stack" as const : "fixture" as const }));
  expect(sizes().stack).toBe(2); // 9 DFU
  expect([...sizes().rises]).toEqual([["sink", 1.5], ["machine", 1.5]]);
  expect(sizes().header(nodes, 0)).toBe(1.5);
  expect(sizes().header(nodes, 1)).toBe(1.5);
  expect(sizes().header([nodes[0], nodes[2], nodes[1]], 1)).toBe(2);
  fixtures[3].kind = "shower"; // 8 DFU
  expect(sizes().stack).toBe(1.5);
  fixtures[0].ventSizeIn = 2;
  expect(sizes().stack).toBe(2);
  expect(sizes().header(nodes, 0)).toBe(1.5);
  expect(sizes().header(nodes, 1)).toBe(2);
});
