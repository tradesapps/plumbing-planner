import { describe, expect, it } from "vitest";
import { defaultConstraints } from "../src/job";
import { weightSets } from "../src/cost";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { estimatePortNetworkCost, holeGuidedLaneCoordinates, searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { SharedFixtureInput } from "../src/lane3/shared-segment-topologies";
import type { Lane3Site } from "../src/lane3/site";

function fixture(id: string, kind: SharedFixtureInput["kind"], x: number, y: number, z: number,
  options: Pick<SharedFixtureInput, "dryVentAllowed" | "wetVentAllowed"> = {}): SharedFixtureInput {
  return { id, kind, drainOutlet: { x, y, z }, floodRimElevationIn: 20, ...options };
}

function twoDryInput(shift = 0, diagonal = 12, heightShift = 0): PortNetworkSearchInput {
  const rootX = 20 + shift;
  const branchFall = 0.5;
  const stationY = 10 + heightShift;
  const fixtures = [
    fixture("lav", "lavatory", rootX - diagonal / 2, stationY + branchFall, diagonal),
    fixture("wc", "water-closet", rootX + 12 - diagonal / 2, stationY - 0.25 + branchFall, -diagonal),
  ];
  return {
    fixtures,
    mainDrainTerminal: { point: { x: rootX + 12 + diagonal / 2 + 12, y: stationY - 0.5, z: 0 }, sizeIn: 3 },
    ventStackTerminal: { x: rootX - 6, y: 40, z: -diagonal / 2 },
    maxTopologies: 100,
    maxBoxes: 50000,
    coarseStepIn: 1,
  };
}

function threeDryInput(): PortNetworkSearchInput {
  const rootX = 20;
  const d = 12;
  const fixtures = [
    fixture("lav", "lavatory", rootX - d / 2, 10.5, d),
    fixture("wc", "water-closet", rootX + 12 - d / 2, 10.25, d),
    fixture("shower", "shower", rootX + 24 - d / 2, 10, -d),
  ];
  return {
    fixtures,
    mainDrainTerminal: { point: { x: rootX + 30 + 12, y: 9.25, z: 0 }, sizeIn: 3 },
    ventStackTerminal: { x: rootX - 6, y: 40, z: -d / 2 },
    maxTopologies: 100,
    maxBoxes: 100000,
    coarseStepIn: 1,
  };
}

function wetTwoFixtureInput(): PortNetworkSearchInput {
  const input = twoDryInput();
  input.fixtures[1] = fixture("wc", "water-closet", input.fixtures[1].drainOutlet.x,
    input.fixtures[1].drainOutlet.y, input.fixtures[1].drainOutlet.z, { dryVentAllowed: false });
  input.mainDrainTerminal.point.y = 9.5;
  input.ventStackTerminal = { x: 20, y: 40, z: 6 };
  return input;
}

function wetThreeFixtureInput(): PortNetworkSearchInput {
  const d = 12;
  const fixtures = [
    fixture("lav", "lavatory", 14, 10.5, d),
    fixture("wc", "water-closet", 26, 10.25, d, { dryVentAllowed: false }),
    fixture("shower", "shower", 38, 10, d, { dryVentAllowed: false }),
  ];
  return {
    fixtures,
    mainDrainTerminal: { point: { x: 62, y: 9.25, z: 0 }, sizeIn: 3 },
    ventStackTerminal: { x: 20, y: 40, z: 6 },
    maxTopologies: 100,
    maxBoxes: 100000,
    coarseStepIn: 1,
  };
}

function washerInput(washerDry: boolean): PortNetworkSearchInput {
  const fixtures = [
    fixture("lav", "lavatory", 14, 10.5, 12),
    fixture("wc", "water-closet", 26, 10.25, 12, { dryVentAllowed: false }),
    fixture("washer", "clothes-washer", 28, 10, -12, { dryVentAllowed: washerDry, wetVentAllowed: true }),
  ];
  return {
    fixtures,
    mainDrainTerminal: { point: { x: 50, y: 9.25, z: 0 }, sizeIn: 3 },
    ventStackTerminal: { x: 14, y: 40, z: -6 },
    maxTopologies: 100,
    maxBoxes: 100000,
    coarseStepIn: 1,
  };
}

function impossibleSlopeInput(): PortNetworkSearchInput {
  const input = twoDryInput();
  input.fixtures = [fixture("lav", "lavatory", 8, 10.5, 12)];
  input.mainDrainTerminal = { point: { x: 100, y: 10.5, z: 0 }, sizeIn: 3 };
  input.ventStackTerminal = { x: 14, y: 40, z: 6 };
  return input;
}

function boxBudgetCutoffInput(): PortNetworkSearchInput {
  const input = washerInput(false);
  input.maxBoxes = 1;
  return input;
}

function requireDryTopology(input: PortNetworkSearchInput): PortNetworkSearchInput {
  input.fixtures.forEach((entry) => { entry.wetVentAllowed = false; });
  input.mainDrainTerminal.point.x = Math.max(input.mainDrainTerminal.point.x,
    ...input.fixtures.map((entry) => entry.drainOutlet.x + Math.abs(entry.drainOutlet.z) + 12));
  const tolerance = input.stationToleranceIn ?? input.coarseStepIn / 2;
  const terminalFallRequirements = input.fixtures.map((entry) => {
    const targetX = entry.drainOutlet.x + Math.abs(entry.drainOutlet.z);
    const horizontal = Math.hypot(Math.abs(entry.drainOutlet.z) + tolerance, entry.drainOutlet.z);
    const lowestStationY = entry.drainOutlet.y - horizontal / 48;
    const longestMainRun = Math.max(0, input.mainDrainTerminal.point.x - (targetX - tolerance));
    return lowestStationY - longestMainRun / 48;
  });
  input.mainDrainTerminal.point.y = Math.min(input.mainDrainTerminal.point.y,
    ...terminalFallRequirements.map((elevation) => elevation - 0.25));
  return input;
}

function assertAccepted(result: ReturnType<typeof searchPortNetworks>): asserts result is Extract<typeof result, { status: "feasible" }> {
  expect(result.status).toBe("feasible");
  if (result.status !== "feasible") throw new Error(`Expected feasible, received ${result.status}`);
  const check = checkPortNetwork(result.route);
  expect(check.violations).toEqual([]);
  expect(check.unsupportedRules).toEqual([]);
  expect(result.verification.status).toBe(check.status);
}

describe("lane3 generic shared-segment search", () => {
  it("A1 discovers screened dry-vented 2- and 3-fixture networks", () => {
    const two = searchPortNetworks(twoDryInput());
    assertAccepted(two);
    expect(two.verification.status).toBe("screened");

    const three = searchPortNetworks(threeDryInput());
    assertAccepted(three);
    expect(three.verification.status).toBe("screened");
  });

  it("A2 discovers shared wet-vent layouts when downstream dry vents are blocked", () => {
    const two = searchPortNetworks(wetTwoFixtureInput());
    assertAccepted(two);
    expect(two.verification.status).toBe("needs_review");
    expect(two.route.fixtures.filter((fixture) => fixture.ventMode === "wet")).toHaveLength(1);
    const twoCheck = checkPortNetwork(two.route);
    expect(twoCheck.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
    expect(two.route.pipes.find((pipe) => pipe.id === "arm.lav.downstream")?.service).toBe("wet-vent");
    expect(two.route.pipes.find((pipe) => pipe.id === "main.lav.downstream")?.service).toBe("wet-vent");

    const three = searchPortNetworks(wetThreeFixtureInput());
    assertAccepted(three);
    expect(three.verification.status).toBe("needs_review");
    expect(three.route.fixtures.filter((fixture) => fixture.ventMode === "wet")).toHaveLength(2);
    const threeCheck = checkPortNetwork(three.route);
    expect(threeCheck.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
    expect(three.route.pipes.find((pipe) => pipe.id === "main.lav.downstream")?.service).toBe("wet-vent");
    expect(three.route.pipes.find((pipe) => pipe.id === "main.wc.downstream")?.service).toBe("wet-vent");
  });

  it("supports a floor outlet through a rolled 45-degree wye branch", () => {
    const input = wetTwoFixtureInput();
    input.fixtures[1] = {
      ...fixture("wc", "water-closet", 26, 10.25, 0, { dryVentAllowed: false }),
      outlet: "floor",
    };
    input.mainDrainTerminal.point.y = 8.5;
    const result = searchPortNetworks(input);
    assertAccepted(result);
    expect(result.route.fixtures.find((entry) => entry.id === "wc")?.kind).toBe("water-closet");
    expect(result.route.pipes.some((pipe) => pipe.id === "drop.wc")).toBe(true);
    expect(result.route.fittings.some((fitting) => fitting.id === "drop-elbow.wc" && fitting.type === "elbow")).toBe(true);
  });

  it("places a P-trap before a shower floor-outlet drop", () => {
    const input = wetTwoFixtureInput();
    input.fixtures[1] = {
      ...fixture("shower", "shower", 26, 10.25, 0, { dryVentAllowed: false }),
      outlet: "floor",
    };
    input.mainDrainTerminal.point.y = 8.5;
    const result = searchPortNetworks(input);
    assertAccepted(result);
    expect(result.route.fittings.some((fitting) => fitting.id === "p-trap.shower" && fitting.type === "p-trap")).toBe(true);
    expect(result.route.pipes.some((pipe) => pipe.id === "drop.shower")).toBe(true);
  });

  it("turns a branch steeper than 45 degrees into a vertical drop and 90-degree elbow", () => {
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 8, 50, 12), floodRimElevationIn: 60 }],
      mainDrainTerminal: { point: { x: 60, y: -1, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 70, z: 6 },
      maxTopologies: 10,
      maxBoxes: 10000,
      coarseStepIn: 1,
    };
    const result = searchPortNetworks(input);
    assertAccepted(result);
    expect(result.route.pipes.some((pipe) => pipe.id === "drop.lav")).toBe(true);
    expect(result.route.fittings.some((fitting) => fitting.id === "drop-elbow.lav" && fitting.type === "elbow")).toBe(true);
  });

  it("uses an existing opening when the generated route crosses framing", () => {
    const input = twoDryInput();
    const baseline = searchPortNetworks(input);
    assertAccepted(baseline);
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
    const site: Lane3Site = {
      members: [{ id: "block-1", kind: "blocking", label: "synthetic blocking", box: {
        min: { x: center.x - 1, y: center.y - 3, z: center.z - 4 },
        max: { x: center.x + 1, y: center.y + 3, z: center.z + 4 },
      }, engineered: false, bearing: false, depthIn: 6, thicknessIn: 2 }],
      openings: [{ id: "hole-1", memberId: "block-1", memberKind: "blocking", memberIndex: 1,
        center, diameterIn: 4, axis: "x", status: "existing" }],
      fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0,
    };
    const checked = searchPortNetworks({ ...input, site });
    assertAccepted(checked);
    expect(checked.route.pipes.find((entry) => entry.id === "main.upstream")?.penetrations).toContainEqual({
      memberId: "block-1", openingId: "hole-1",
    });
  });

  it("derives hole-guided trunk lanes from the across-trunk axis in a rotated frame", () => {
    const input = twoDryInput();
    input.frame = { origin: { x: 54, z: 72 }, axis: { x: 0, z: 1 } };
    input.site = {
      members: [],
      openings: [59, 75, 91, 107].map((x, index) => ({ id: `hole-${index + 1}`, memberId: `joist-${index + 1}`,
        memberKind: "joist" as const, memberIndex: index + 1, center: { x, y: 0, z: 30 }, diameterIn: 2.5,
        axis: "x" as const, status: "existing" as const })),
      fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0.125,
    };
    expect(holeGuidedLaneCoordinates(input)).toEqual([-42]);
  });

  it("does not prune a legal world-frame route using a local main-terminal coordinate", () => {
    const input: PortNetworkSearchInput = {
      fixtures: [fixture("lav", "lavatory", 0, 10, 10, { dryVentAllowed: true, wetVentAllowed: false })],
      mainDrainTerminal: { point: { x: 50, y: 8, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 0, y: 40, z: 0 },
      maxTopologies: 10, maxBoxes: 10000, coarseStepIn: 1, stationToleranceIn: 0,
      frame: { origin: { x: 0, z: 0 }, axis: { x: 0, z: 1 } },
      site: {
        members: [{ id: "blocking-1", kind: "blocking", label: "rotated-frame block", box: {
          min: { x: 20, y: 0, z: -10 }, max: { x: 21, y: 20, z: 12 },
        }, engineered: false, bearing: false, depthIn: 20, thicknessIn: 1 }],
        openings: [], fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints: defaultConstraints(),
        pipeClearanceIn: 0, holeClearanceIn: 0,
      },
    };
    const result = searchPortNetworks(input);
    assertAccepted(result);
    expect(result.verification.status).toBe("screened");
    expect(result.tierSearchStats?.[0].stats.rangesPruned).toBe(0);
  });

  it("uses a 2.5-inch existing hole with 0.125-inch preferred clearance in Tier 0", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    const baseline = searchPortNetworks(input);
    assertAccepted(baseline);
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
    const result = searchPortNetworks({ ...input, site: {
      members: [{ id: "joist-1", kind: "joist", label: "synthetic joist", box: {
        min: { x: center.x - 0.25, y: center.y - 6, z: center.z - 4 },
        max: { x: center.x + 0.25, y: center.y + 6, z: center.z + 4 },
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [{ id: "hole-2.5", memberId: "joist-1", memberKind: "joist", memberIndex: 1,
        center, diameterIn: 2.5, axis: "x", status: "existing" }],
      fixtureOutlets: { lav: "wall", wc: "floor" }, washerBoxes: [], constraints: defaultConstraints(),
      pipeClearanceIn: 0, holeClearanceIn: 0.125,
    } });
    assertAccepted(result);
    expect(result.searchTier).toBe(0);
    expect(result.route.modifications ?? []).toEqual([]);
  });

  it("prices an existing-hole enlargement at quarter-inch resolution", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    const baseline = searchPortNetworks(input);
    assertAccepted(baseline);
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const planeX = (from.x + to.x) / 2;
    const t = (planeX - from.x) / (to.x - from.x);
    const center = { x: planeX, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
    const modified = searchPortNetworks({ ...input, site: {
      members: [{ id: "joist-1", kind: "blocking", label: "synthetic member", box: {
        min: { x: planeX - 0.25, y: center.y - 4, z: center.z - 4 },
        max: { x: planeX + 0.25, y: center.y + 4, z: center.z + 4 },
      }, engineered: false, bearing: false, depthIn: 8, thicknessIn: 0.5 }],
      openings: [{ id: "small-hole", memberId: "joist-1", memberKind: "blocking", memberIndex: 1,
        center, diameterIn: 2.25, axis: "x", status: "existing" }],
      fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints: defaultConstraints(),
      pipeClearanceIn: 0, holeClearanceIn: 0,
    } });
    assertAccepted(modified);
    expect(modified.searchTier).toBe(1);
    expect(modified.route.modifications).toHaveLength(1);
    expect(modified.route.modifications?.[0]).toMatchObject({ kind: "enlarge-hole", tier: 1 });
    expect(modified.route.modifications?.[0].amountIn! % 0.25).toBe(0);
    expect(modified.route.proposedOpenings?.[0].diameterIn).toBe(2.25 + modified.route.modifications![0].amountIn);
    expect(modified.route.proposedOpenings?.[0].diameterIn).toBeGreaterThan(2.25);
    expect(modified.estimatedCost).toBeCloseTo(
      estimatePortNetworkCost({ ...modified.route, modifications: [] }) + modified.route.modifications![0].cost, 8);
  });

  it("offers a permitted joist bore only in Tier 2 after strict and Tier 1 fail", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    const baseline = searchPortNetworks(input);
    assertAccepted(baseline);
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const axis = Math.abs(to.x - from.x) >= Math.abs(to.z - from.z) ? "x" as const : "z" as const;
    const longAxis = axis === "x" ? "z" as const : "x" as const;
    const plane = (from[axis] + to[axis]) / 2;
    const t = (plane - from[axis]) / (to[axis] - from[axis]);
    const center = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
      z: from.z + (to.z - from.z) * t };
    const min = { ...center, [axis]: plane - 0.25, y: center.y - 6, [longAxis]: center[longAxis] - 2 };
    const max = { ...center, [axis]: plane + 0.25, y: center.y + 6, [longAxis]: center[longAxis] + 2 };
    const constraints = defaultConstraints();
    constraints.allowJoistPenetrations = true;
    const modified = searchPortNetworks({ ...input, site: {
      members: [{ id: "joist-1", kind: "joist", label: "synthetic joist", box: {
        min, max,
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [], fixtureOutlets: { lav: "wall", wc: "floor" }, washerBoxes: [], constraints,
      pipeClearanceIn: 0, holeClearanceIn: 0,
    } });
    assertAccepted(modified);
    expect(modified.tierSearchStats?.map((entry) => entry.tier)).toEqual([0, 1, 2]);
    expect(modified.searchTier).toBe(2);
    expect(modified.route.modifications).toHaveLength(1);
    expect(modified.route.modifications?.[0]).toMatchObject({ kind: "joist-bore", tier: 2 });
    expect(modified.route.proposedOpenings?.[0].diameterIn).toBe(2.5);
  });

  it("returns the candidate in the JobInput world frame", () => {
    const input = twoDryInput();
    input.frame = { origin: { x: 100, z: 50 }, axis: { x: 0, z: 1 } };
    const result = searchPortNetworks(input);
    assertAccepted(result);
    const terminal = result.route.ports.find((entry) => entry.id === "main.terminal")!;
    expect(terminal.point.x).toBeCloseTo(100);
    expect(terminal.point.z).toBeCloseTo(50 + input.mainDrainTerminal.point.x);
    expect(checkPortNetwork(result.route).violations).toEqual([]);
  });

  it("reports route cost under each shared lane weight set", () => {
    const costs = weightSets().map(({ weights }) => {
      const result = searchPortNetworks({ ...twoDryInput(), costWeights: weights });
      assertAccepted(result);
      expect(result.estimatedCost).toBeTypeOf("number");
      return result.estimatedCost!;
    });
    expect(new Set(costs).size).toBeGreaterThan(1);
  });

  it("adds the explicit priced modification cost to the route estimate", () => {
    const result = searchPortNetworks(twoDryInput());
    assertAccepted(result);
    const unmodified = estimatePortNetworkCost(result.route);
    const priced = estimatePortNetworkCost({ ...result.route, modifications: [
      { id: "move-outlet", kind: "move-outlet", tier: 1, amountIn: 0.25, cost: 450 },
    ] });
    expect(priced - unmodified).toBeCloseTo(450, 8);
  });

  it("prunes a whole candidate box when a required branch crosses solid framing away from every hole", () => {
    const input: PortNetworkSearchInput = {
      fixtures: [fixture("lav", "lavatory", 0, 10, 10, { dryVentAllowed: true, wetVentAllowed: false })],
      mainDrainTerminal: { point: { x: 50, y: 8, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 0, y: 40, z: 0 },
      maxTopologies: 10, maxBoxes: 1000, coarseStepIn: 1, stationToleranceIn: 0,
      site: {
        members: [{ id: "blocking-stud", kind: "stud", label: "blocking stud", box: {
          min: { x: 4.75, y: 0, z: 0 }, max: { x: 5.25, y: 20, z: 10 },
        }, engineered: false, bearing: false, depthIn: 5.5, thicknessIn: 0.5 }],
        openings: [], fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints: defaultConstraints(),
        pipeClearanceIn: 0, holeClearanceIn: 0,
      },
    };
    const result = searchPortNetworks(input);
    expect(result.status).toBe("infeasible");
    expect(result.tierSearchStats?.[0].status).toBe("infeasible");
    expect(result.tierSearchStats?.[0].stats.rangesPruned).toBeGreaterThan(0);
    expect(result.tierSearchStats?.[1].stats.checkerRejected).toBeGreaterThan(0);
    expect(result.tierSearchStats?.map((entry) => entry.tier)).toEqual([0, 1, 2]);
  });

  it("A3 rejects washer wet-vent use and finds a dry-vented washer branch", () => {
    const forbidden = searchPortNetworks(washerInput(false));
    expect(forbidden.status).toBe("unsupported");
    if (forbidden.status === "unsupported") {
      expect(forbidden.unsupportedRules.some((reason) => reason.includes("clothes-washer"))).toBe(true);
    }

    const truncated = washerInput(true);
    truncated.maxTopologies = 1;
    const capped = searchPortNetworks(truncated);
    expect(capped.status).toBe("budget_exhausted");
    expect(capped.topologyEnumerationStatus).toBe("budget_exhausted");

    const complete = washerInput(true);
    complete.maxTopologies = 2;
    const completeSearch = searchPortNetworks(complete);
    assertAccepted(completeSearch);

    const permitted = searchPortNetworks(washerInput(true));
    assertAccepted(permitted);
    expect(permitted.route.fixtures.find((fixture) => fixture.kind === "clothes-washer")?.ventMode).toBe("dry");
    expect(checkPortNetwork(permitted.route).needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
  });

  it("A4 distinguishes exhaustive infeasibility from topology and box cutoffs", () => {
    const noRoute = searchPortNetworks(impossibleSlopeInput());
    expect(noRoute.status).toBe("infeasible");
    if (noRoute.status === "infeasible") {
      expect(noRoute.resolutionIn).toBe(0.25);
      expect(noRoute.blockingReasons.some((reason) => reason.includes("Main segment"))).toBe(true);
    }

    const cutoff = searchPortNetworks(boxBudgetCutoffInput());
    expect(cutoff.status).toBe("budget_exhausted");
    expect(cutoff.stats.boxesExamined).toBe(1);
    expect(cutoff.tierSearchStats?.map((entry) => entry.tier)).toEqual([0]);

    const topologyCutoff = twoDryInput();
    topologyCutoff.fixtures.reverse();
    topologyCutoff.maxTopologies = 1;
    expect(searchPortNetworks(topologyCutoff).status).toBe("budget_exhausted");
  });

  it("A5 fuzzes 50 geometry variants and the independent checker rejects mutated witnesses", () => {
    let seed = 0x51a7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x1_0000_0000;
    };
    let feasible = 0;
    const fuzzStarted = performance.now();
    const fuzzStats = { boxesExamined: 0, rangesPruned: 0, candidateRoutes: 0, checkerRejected: 0 };
    for (let index = 0; index < 50; index++) {
      const shift = Math.round((random() - 0.5) * 16 * 4) / 4;
      const diagonal = 10 + Math.floor(random() * 5);
      const heightShift = Math.round((random() - 0.5) * 4 * 4) / 4;
      const input = twoDryInput(shift, diagonal, heightShift);
      if (index % 2 === 0) input.fixtures[1].drainOutlet.z = Math.abs(input.fixtures[0].drainOutlet.z);
      if (index % 7 === 0) input.fixtures[1].drainOutlet.z = 24;
      requireDryTopology(input);
      input.ventStackTerminal.x += Math.round((random() - 0.5) * 8 * 4) / 4;
      input.ventStackTerminal.z += Math.round((random() - 0.5) * 16 * 4) / 4;
      const result = searchPortNetworks(input);
      assertAccepted(result);
      feasible++;
      fuzzStats.boxesExamined += result.stats.boxesExamined;
      fuzzStats.rangesPruned += result.stats.rangesPruned;
      fuzzStats.candidateRoutes += result.stats.candidateRoutes;
      fuzzStats.checkerRejected += result.stats.checkerRejected;
      const checked = checkPortNetwork(result.route);
      expect(checked.violations).toEqual([]);
      expect(checked.unsupportedRules).toEqual([]);
      expect(result.verification.status).toBe("screened");
      expect(result.route.fixtures.every((entry) => entry.ventMode === "dry")).toBe(true);
    }
    console.info("A5 randomized dry-layout SearchStats", {
      scenarios: feasible,
      elapsedMs: Number((performance.now() - fuzzStarted).toFixed(3)),
      ...fuzzStats,
    });
    expect(feasible).toBeGreaterThan(0);

    const stackShifted = requireDryTopology(twoDryInput());
    stackShifted.ventStackTerminal.x += 1;
    assertAccepted(searchPortNetworks(stackShifted));

    const sameSide = twoDryInput();
    sameSide.fixtures[1].drainOutlet.z = Math.abs(sameSide.fixtures[0].drainOutlet.z);
    requireDryTopology(sameSide);
    assertAccepted(searchPortNetworks(sameSide));

    const deepOffset = twoDryInput();
    deepOffset.fixtures[1].drainOutlet.z = 24;
    requireDryTopology(deepOffset);
    assertAccepted(searchPortNetworks(deepOffset));

    const baseline = searchPortNetworks(twoDryInput());
    assertAccepted(baseline);
    const witness = baseline.route;

    const badSlope = structuredClone(witness);
    const mainPipe = badSlope.pipes.find((pipe) => pipe.id.startsWith("main."))!;
    badSlope.ports.find((port) => port.id === mainPipe.toPortId)!.point.y =
      badSlope.ports.find((port) => port.id === mainPipe.fromPortId)!.point.y;
    expect(checkPortNetwork(badSlope).violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);

    const noStack = structuredClone(witness);
    noStack.connections = noStack.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    expect(checkPortNetwork(noStack).violations.length).toBeGreaterThan(0);

    const lowVent = structuredClone(witness);
    const riseTop = { ...lowVent.ports.find((port) => port.id === "dry-rise.lav.to")!.point, y: 19 };
    for (const port of lowVent.ports) {
      if (port.id === "dry-rise.lav.to" || port.componentId === "dry-elbow.lav" ||
          port.componentId === "air-lateral.lav" || (port.componentId === "air-tee.lav" && port.role === "branch-in")) {
        port.point = { ...riseTop };
      }
    }
    expect(checkPortNetwork(lowVent).violations.some((finding) => finding.rule.includes("UPC 905 dry vent rise"))).toBe(true);
  });

  it("A6 reports per-scenario search stats and runtime inputs", () => {
    const cases = [
      ["A1-dry-2", twoDryInput()],
      ["A1-dry-3", threeDryInput()],
      ["A2-wet-2", wetTwoFixtureInput()],
      ["A2-wet-3", wetThreeFixtureInput()],
      ["A3-washer-wet-blocked", washerInput(false)],
      ["A3-washer-dry-branch", washerInput(true)],
      ["A4-infeasible", impossibleSlopeInput()],
      ["A4-box-cap", boxBudgetCutoffInput()],
    ] as const;
    for (const [name, input] of cases) {
      const started = performance.now();
      const result = searchPortNetworks(input);
      const elapsedMs = performance.now() - started;
      expect(elapsedMs).toBeGreaterThanOrEqual(0);
      expect(result.stats).toMatchObject({
        boxesExamined: expect.any(Number), rangesPruned: expect.any(Number), candidateRoutes: expect.any(Number), checkerRejected: expect.any(Number),
      });
      // Keep the numbers available to CI output for the PR report.
      console.info("A6 SearchStats", { case: name, elapsedMs: Number(elapsedMs.toFixed(3)), status: result.status,
        searchTier: result.searchTier, stats: result.stats, tierSearchStats: result.tierSearchStats });
    }
  });
});
