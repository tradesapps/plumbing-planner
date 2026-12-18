import { describe, expect, it } from "vitest";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { SharedFixtureInput } from "../src/lane3/shared-segment-topologies";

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

function budgetCutoffInput(): PortNetworkSearchInput {
  const input = twoDryInput();
  input.fixtures.reverse();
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
    expect(permitted.stats.checkerRejected).toBeGreaterThan(0);
    expect(checkPortNetwork(permitted.route).needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
  });

  it("A4 distinguishes exhaustive infeasibility from topology and box cutoffs", () => {
    const noRoute = searchPortNetworks(impossibleSlopeInput());
    expect(noRoute.status).toBe("infeasible");
    if (noRoute.status === "infeasible") {
      expect(noRoute.resolutionIn).toBe(0.25);
      expect(noRoute.blockingReasons.some((reason) => reason.includes("Main segment"))).toBe(true);
    }

    const cutoff = searchPortNetworks(budgetCutoffInput());
    expect(cutoff.status).toBe("budget_exhausted");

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
      ["A4-budget", budgetCutoffInput()],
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
      console.info("A6 SearchStats", { case: name, elapsedMs: Number(elapsedMs.toFixed(3)), ...result.stats, status: result.status });
    }
  });
});
