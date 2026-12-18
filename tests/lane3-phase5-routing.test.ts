import { describe, expect, it } from "vitest";
import { defaultConstraints } from "../src/job";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { SharedFixtureInput } from "../src/lane3/shared-segment-topologies";
import type { Lane3Site } from "../src/lane3/site";

function fixture(id: string, kind: SharedFixtureInput["kind"], x: number, y: number, z: number,
  options: Partial<SharedFixtureInput> = {}): SharedFixtureInput {
  return { id, kind, drainOutlet: { x, y, z }, floodRimElevationIn: 31, ...options };
}

function member(id: string, kind: Lane3Site["members"][number]["kind"], min: { x: number; y: number; z: number },
  max: { x: number; y: number; z: number }, depthIn: number): Lane3Site["members"][number] {
  return { id, kind, label: id, box: { min, max }, engineered: false, bearing: false, depthIn, thicknessIn: 1.5 };
}

/** Joists run with the trunk and leave one open bay. An unrelated stack opening sits further along the wall. */
function bayInput(): PortNetworkSearchInput {
  const constraints = defaultConstraints();
  const site: Lane3Site = {
    wallAlong: "z",
    members: [
      member("joist-a", "joist", { x: 0, y: -10, z: 8 }, { x: 80, y: -0.75, z: 9.5 }, 9.25),
      member("joist-b", "joist", { x: 0, y: -10, z: 22.5 }, { x: 80, y: -0.75, z: 24 }, 9.25),
      member("plate-bottom", "plate", { x: 0, y: 0, z: 0 }, { x: 3.5, y: 1.5, z: 80 }, 3.5),
      member("subfloor", "subfloor", { x: 0, y: -0.75, z: 0 }, { x: 80, y: 0, z: 80 }, 0.75),
    ],
    openings: [
      { id: "existing-stack:plate-bottom", memberId: "plate-bottom", memberKind: "plate", memberIndex: 0,
        center: { x: 1.75, y: 0.75, z: 50 }, diameterIn: 3, axis: "y", status: "existing" },
      { id: "floor-outlet-far", memberId: "subfloor", memberKind: "subfloor", memberIndex: 0,
        center: { x: 40, y: -0.375, z: 54 }, diameterIn: 4, axis: "y", status: "existing" },
    ],
    fixtureOutlets: { lav: "wall", lav2: "wall", wc: "floor" },
    washerBoxes: [],
    constraints,
    pipeClearanceIn: 0.25,
    holeClearanceIn: 0.125,
  };
  return {
    fixtures: [
      fixture("lav", "lavatory", 1.75, 24, 16, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true }),
    ],
    mainDrainTerminal: { point: { x: 70, y: -8, z: 16 }, sizeIn: 3 },
    ventStackTerminal: { x: 1.75, y: 80, z: 50 },
    maxTopologies: 20,
    maxBoxes: 200,
    coarseStepIn: 12,
    stationToleranceIn: 0,
    site,
  };
}

describe("lane3 phase 5 routing", () => {
  it("keeps wall drops in joist bays when unrelated plate and floor openings exist", () => {
    const result = searchPortNetworks(bayInput());
    expect(result.status, JSON.stringify(result.tierSearchStats)).toBe("feasible");
    if (result.status !== "feasible") return;
    const ports = new Map(result.route.ports.map((port) => [port.id, port]));
    const drop = result.route.pipes.find((pipe) => pipe.id === "drop.lav")!;
    const at = ports.get(drop.fromPortId)!.point;
    expect(at.z).toBeGreaterThan(9.5);
    expect(at.z).toBeLessThan(22.5);
    expect(Math.abs(at.z - 50)).toBeGreaterThan(8);
    expect(result.route.modifications?.some((modification) => modification.kind === "joist-bore")).toBe(false);
  });

  it("staggers two wall drops in one joist bay onto strictly increasing stations", () => {
    const input = bayInput();
    input.fixtures = [
      fixture("lav", "lavatory", 1.75, 24, 14, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true }),
      fixture("lav2", "lavatory", 1.75, 24, 18, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true, wetVentAllowed: false }),
    ];
    input.site!.fixtureOutlets = { lav: "wall", lav2: "wall" };
    const result = searchPortNetworks(input);
    expect(result.status, JSON.stringify(result.tierSearchStats)).toBe("feasible");
    if (result.status !== "feasible") return;
    const ports = new Map(result.route.ports.map((port) => [port.id, port]));
    const station = (id: string) => ports.get(`wye.${id}.run-out`)!.point.x;
    const order = result.route.fixtures.map((fixture) => fixture.id);
    expect(order).toHaveLength(2);
    expect(station(order[1])).toBeGreaterThan(station(order[0]));
    const drops = order.map((id) => ports.get(result.route.pipes.find((pipe) => pipe.id === `drop.${id}`)!.fromPortId)!.point.z);
    expect(drops.every((value) => value > 9.5 && value < 22.5)).toBe(true);
    expect(Math.abs(drops[0] - drops[1])).toBeGreaterThan(1);
  });

  it("drops a floor outlet that sits on the trunk into the open side of the bay", () => {
    const input = bayInput();
    input.fixtures = [
      fixture("lav", "lavatory", 1.75, 24, 14, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true }),
      fixture("wc", "water-closet", 28, 0, 16, { outlet: "floor", sizeIn: 3, dryVentAllowed: false }),
    ];
    input.site!.openings.push({
      id: "floor-outlet-wc", memberId: "subfloor", memberKind: "subfloor", memberIndex: 0,
      center: { x: 28, y: -0.375, z: 16 }, diameterIn: 3.625, axis: "y", status: "existing",
    });
    const result = searchPortNetworks(input);
    expect(result.status, JSON.stringify(result.tierSearchStats)).toBe("feasible");
    if (result.status !== "feasible") return;
    const drop = result.route.pipes.find((pipe) => pipe.id === "drop.wc")!;
    expect(drop.penetrations).toEqual(expect.arrayContaining([
      expect.objectContaining({ openingId: "floor-outlet-wc" }),
    ]));
    const ports = new Map(result.route.ports.map((port) => [port.id, port]));
    const arm = result.route.pipes.find((pipe) => pipe.id.startsWith("arm.wc"))!;
    expect(Math.abs(ports.get(arm.fromPortId)!.point.z - ports.get(arm.toPortId)!.point.z)).toBeGreaterThan(0);
    const checked = checkPortNetwork(result.route, input.site);
    expect(checked.violations).toEqual([]);
    expect(checked.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
  });

  it("threads one branch through several collinear existing joist holes", () => {
    const input: PortNetworkSearchInput = {
      fixtures: [
        fixture("lav", "lavatory", 14, 12, 8, { dryVentAllowed: true, sizeIn: 2 }),
        fixture("wc", "water-closet", 32, 11.5, -8, { dryVentAllowed: true, sizeIn: 2 }),
      ],
      mainDrainTerminal: { point: { x: 56, y: 10, z: 0 }, sizeIn: 2 },
      ventStackTerminal: { x: 8, y: 48, z: 0 },
      maxTopologies: 10,
      maxBoxes: 50,
      coarseStepIn: 1,
      stationToleranceIn: 0,
    };
    const baseline = searchPortNetworks(input);
    expect(baseline.status).toBe("feasible");
    if (baseline.status !== "feasible") return;
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((port) => [port.id, port]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const holes = [0.3, 0.5, 0.7].map((fraction, index) => {
      const center = {
        x: from.x + (to.x - from.x) * fraction,
        y: from.y + (to.y - from.y) * fraction,
        z: from.z + (to.z - from.z) * fraction,
      };
      return { id: `hole-${index + 1}`, center };
    });
    const result = searchPortNetworks({ ...input, site: {
      members: holes.map((hole) => member(`joist-${hole.id}`, "joist",
        { x: hole.center.x - 0.75, y: hole.center.y - 4.625, z: hole.center.z - 0.75 },
        { x: hole.center.x + 0.75, y: hole.center.y + 4.625, z: hole.center.z + 0.75 }, 9.25)),
      openings: holes.map((hole, index) => ({
        id: hole.id, memberId: `joist-${hole.id}`, memberKind: "joist" as const, memberIndex: index + 1,
        center: hole.center, diameterIn: 3, axis: "x" as const, status: "existing" as const,
      })),
      fixtureOutlets: {},
      washerBoxes: [],
      constraints: defaultConstraints(),
      pipeClearanceIn: 0,
      holeClearanceIn: 0,
    } });
    expect(result.status, JSON.stringify(result.tierSearchStats)).toBe("feasible");
    if (result.status !== "feasible") return;
    const used = new Set(result.route.pipes.flatMap((entry) => (entry.penetrations ?? []).map((use) => use.openingId)));
    expect([...used]).toEqual(expect.arrayContaining(holes.map((hole) => hole.id)));
    expect(result.route.modifications?.some((modification) => modification.kind === "joist-bore") ?? false).toBe(false);
  });

  it("vents a floor outlet from an upstream dry fixture without a wet-vent air-path failure", () => {
    const input = bayInput();
    input.fixtures = [
      fixture("lav", "lavatory", 1.75, 24, 14, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true }),
      fixture("wc", "water-closet", 28, 0, 16, { outlet: "floor", sizeIn: 3, dryVentAllowed: true, wetVentAllowed: true }),
    ];
    input.site!.openings.push({
      id: "floor-outlet-wc", memberId: "subfloor", memberKind: "subfloor", memberIndex: 0,
      center: { x: 28, y: -0.375, z: 16 }, diameterIn: 3.625, axis: "y", status: "existing",
    });
    const result = searchPortNetworks(input);
    expect(result.status, JSON.stringify(result.tierSearchStats)).toBe("feasible");
    if (result.status !== "feasible") return;
    expect(result.route.fixtures.find((entry) => entry.id === "wc")?.ventMode).toBe("wet");
    expect(result.route.fixtures.find((entry) => entry.id === "lav")?.ventMode).toBe("dry");
    const checked = checkPortNetwork(result.route, input.site);
    expect(checked.violations).toEqual([]);
    expect(checked.unsupportedRules).toEqual([]);
    expect(checked.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
    expect(checked.status === "screened" || checked.status === "needs_review").toBe(true);
  });
});
