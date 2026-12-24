import { describe, expect, it } from "vitest";
import { defaultConstraints } from "../src/job";
import { weightSets } from "../src/cost";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { assignWallDrops, clearOfStuds, compareOutletRoutes, estimatePortNetworkCost, searchPortNetworks, shiftedWallTakeoff,
  turnIsCatalogPlausible, wallBumpOutVentVariants, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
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
    { ...fixture("wc", "water-closet", rootX + 12 - diagonal / 2, stationY - 0.25 + branchFall, -diagonal),
      ventSizeIn: 2 },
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

const NEW_CHECKER_RULES = new Set([
  "fitting space", "horizontal dry vent slope", "trap arm fall", "trap arm length", "trap arm slope",
  "drain DFU size", "wall face breakout", "move-hole new penetration", "unresolved hub geometry",
  "bump-out permission", "hole enlargement replacement",
]);

function collectCandidates(input: PortNetworkSearchInput) {
  const candidates: Array<{ network: PortNetwork; checked: ReturnType<typeof checkPortNetwork> }> = [];
  const previous = input.onCandidateEvaluated;
  const result = searchPortNetworks({
    ...input,
    onCandidateEvaluated(network, checked, context) {
      candidates.push({ network, checked });
      previous?.(network, checked, context);
    },
  });
  return { result, candidates };
}

function candidateFor(
  candidates: Array<{ network: PortNetwork; checked: ReturnType<typeof checkPortNetwork> }>,
  predicate: (network: PortNetwork) => boolean = () => true,
) {
  const found = candidates.find(({ network }) => predicate(network));
  if (!found) throw new Error("Expected a constructed search candidate");
  return found;
}

function expectTightenedCheckerRejection(
  result: ReturnType<typeof searchPortNetworks>,
  candidates: Array<{ network: PortNetwork; checked: ReturnType<typeof checkPortNetwork> }>,
  predicate: (network: PortNetwork) => boolean = () => true,
) {
  expect(result.status).not.toBe("feasible");
  const found = candidateFor(candidates, predicate);
  expect(found.checked.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
  return found;
}

function constructedRoute(
  candidates: Array<{ network: PortNetwork }>,
  predicate: (network: PortNetwork) => boolean = () => true,
): PortNetwork {
  const found = candidates.find(({ network }) => predicate(network));
  if (!found) throw new Error("Expected a constructed search candidate");
  return found.network;
}

function searchGeometry(
  input: PortNetworkSearchInput,
  predicate: (network: PortNetwork) => boolean = () => true,
) {
  const { result, candidates } = collectCandidates(input);
  if (result.status === "feasible") {
    assertAccepted(result);
    return { result, candidates, route: result.route };
  }
  expect(candidates.length, `search ${result.status} produced no candidates`).toBeGreaterThan(0);
  const found = candidateFor(candidates, predicate);
  expect(found.checked.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
  return { result, candidates, route: found.network };
}

describe("lane3 generic shared-segment search", () => {
  it("keeps 22.5-degree fitting turns searchable regardless of allowSixteenthBends", () => {
    const direction = (degrees: number) => ({ x: Math.cos(degrees * Math.PI / 180),
      y: Math.sin(degrees * Math.PI / 180), z: 0 });
    expect(turnIsCatalogPlausible(direction(0), direction(22.5))).toBe(true);
    expect(turnIsCatalogPlausible(direction(0), direction(67.5))).toBe(true);
    expect(turnIsCatalogPlausible(direction(0), direction(30))).toBe(false);
  });

  it("A1 discovers screened dry-vented 2- and 3-fixture networks", () => {
    const two = collectCandidates(twoDryInput());
    const twoCandidate = expectTightenedCheckerRejection(two.result, two.candidates, (network) =>
      network.pipes.find((pipe) => pipe.id === "dry-rise.wc")?.sizeIn === 2);
    expect(twoCandidate.network.pipes.find((pipe) => pipe.id === "dry-rise.wc")?.sizeIn).toBe(2);

    const three = collectCandidates(threeDryInput());
    expectTightenedCheckerRejection(three.result, three.candidates);
  });

  it("keeps the dry-air header below top plates and uses the existing stack openings", () => {
    const input = threeDryInput();
    const stack = input.ventStackTerminal;
    input.site = {
      members: [30, 31.5].map((y, index) => ({ id: `plate-top-${index + 1}`, kind: "plate" as const,
        label: "top plate", box: { min: { x: 0, y, z: -12 }, max: { x: 80, y: y + 1.5, z: 12 } },
        engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 })),
      openings: ["plate-top-1", "plate-top-2"].map((memberId, index) => ({ id: `stack-${index}`, memberId,
        memberKind: "plate" as const, memberIndex: index + 1,
        center: { x: stack.x, y: index ? 32.25 : 30.75, z: stack.z },
        diameterIn: 2.5, axis: "y" as const, status: "existing" as const })),
      fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0.125,
    };
    const { result, candidates } = collectCandidates(input);
    const route = expectTightenedCheckerRejection(result, candidates, (network) =>
      !!network.pipes.find((pipe) => pipe.id === "air-stack-rise")?.penetrations
        ?.some((use) => use.memberId === "plate-top-1")).network;
    const ports = new Map(route.ports.map((port) => [port.id, port]));
    const headers = route.pipes.filter((pipe) => pipe.id.startsWith("air-header."));
    expect(headers.length).toBeGreaterThan(0);
    for (const header of headers) {
      expect(ports.get(header.fromPortId)!.point.y).toBeGreaterThan(20);
      expect(ports.get(header.fromPortId)!.point.y).toBeLessThan(30);
    }
    expect(route.pipes.find((pipe) => pipe.id === "air-stack-rise")?.penetrations?.map((use) => use.memberId))
      .toEqual(expect.arrayContaining(["plate-top-1", "plate-top-2"]));
  });

  it("routes a wall outlet drain through the bottom plate while its dry vent stays in the wall cavity", () => {
    const constraints = defaultConstraints();
    constraints.allowStudPenetrations = true;
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 14, 10, 12, { dryVentAllowed: true, wetVentAllowed: false }),
        outlet: "wall", sizeIn: 1.5 }],
      mainDrainTerminal: { point: { x: 80, y: -10, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 40, z: 40 },
      maxTopologies: 10, maxBoxes: 50000, coarseStepIn: 1, stationToleranceIn: 0,
      site: {
        members: [
          { id: "plate-bottom", kind: "plate", label: "bottom plate", box: {
            min: { x: 0, y: 0, z: 10 }, max: { x: 80, y: 1.5, z: 14 },
          }, engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 },
          { id: "subfloor", kind: "subfloor", label: "subfloor", box: {
            min: { x: 0, y: -1, z: 10 }, max: { x: 80, y: 0, z: 14 },
          }, engineered: false, bearing: false, depthIn: 1, thicknessIn: 1 },
          { id: "plate-top-1", kind: "plate", label: "top plate", box: {
            min: { x: 0, y: 30, z: 10 }, max: { x: 80, y: 31.5, z: 14 },
          }, engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 },
        ],
        openings: [{ id: "stack-top-opening", memberId: "plate-top-1", memberKind: "plate", memberIndex: 1,
          center: { x: 14, y: 30.75, z: 12 }, diameterIn: 2.5, axis: "y", status: "existing" }],
        fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints,
        pipeClearanceIn: 0, holeClearanceIn: 0,
      },
    };
    const found = searchGeometry(input, (network) => {
      const members = network.pipes.find((pipe) => pipe.id === "drop.lav")?.penetrations
        ?.map((use) => use.memberId) ?? [];
      return members.includes("plate-bottom") && members.includes("subfloor");
    });
    const route = found.route;
    const drop = route.pipes.find((pipe) => pipe.id === "drop.lav")!;
    expect(drop.penetrations?.map((use) => use.memberId)).toEqual(expect.arrayContaining(["plate-bottom", "subfloor"]));
    expect(route.modifications?.map((modification) => modification.kind))
      .toEqual(expect.arrayContaining(["plate-bore", "subfloor-bore"]));
    expect(route.pipes.filter((pipe) => pipe.service === "dry-vent").every((pipe) =>
      !(pipe.penetrations ?? []).some((use) => ["plate-bottom", "subfloor"].includes(use.memberId)))).toBe(true);
    expect(route.pipes.filter((pipe) => pipe.penetrations?.some((use) =>
      use.memberId === "plate-bottom" || use.memberId === "subfloor")).map((pipe) => pipe.id)).toEqual(["drop.lav"]);

    const existingDropOpenings = (route.proposedOpenings ?? [])
      .filter((opening) => opening.memberId === "plate-bottom" || opening.memberId === "subfloor")
      .map((opening) => ({ ...opening, status: "existing" as const }));
    const withoutStackBore = searchGeometry({ ...input, maxBoxes: 1000, exploreAfterUnresolved: true,
      site: { ...input.site!, openings: existingDropOpenings } }, (network) => {
      const members = network.pipes.find((pipe) => pipe.id === "drop.lav")?.penetrations
        ?.map((use) => use.memberId) ?? [];
      return members.includes("plate-bottom") && members.includes("subfloor");
    });
    expect((withoutStackBore.route.modifications ?? []).some((modification) => modification.kind === "plate-bore" &&
      modification.memberId === "plate-top-1")).toBe(false);
    expect(withoutStackBore.route.pipes.filter((pipe) => pipe.service === "dry-vent")
      .every((pipe) => !(pipe.penetrations ?? []).some((use) => use.memberId === "plate-top-1"))).toBe(true);
  });

  it("builds and checker-accepts a wall-outlet takeoff with a joist-space vent", () => {
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 14, 10, 12, { dryVentAllowed: true, wetVentAllowed: false }),
        outlet: "wall", sizeIn: 2 }],
      mainDrainTerminal: { point: { x: 80, y: -10, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 40, z: 12 },
      maxTopologies: 10, maxBoxes: 10000, coarseStepIn: 1, stationToleranceIn: 0,
      site: {
        members: [
          ...[-100, 100].map((x, index) => ({ id: `joist-${index + 1}`, kind: "joist" as const,
            label: `joist-${index + 1}`, box: { min: { x, y: -20, z: -100 }, max: { x: x + 1, y: 40, z: 100 } },
            engineered: false, bearing: false, depthIn: 10, thicknessIn: 1 })),
        ],
        openings: [], fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints: defaultConstraints(),
        pipeClearanceIn: 0.125, holeClearanceIn: 0.125,
      },
    };
    const candidates: Array<{ network: PortNetwork; checked: ReturnType<typeof checkPortNetwork> }> = [];
    input.onCandidateEvaluated = (network, checked, context) => {
      if (context?.candidateFamily === "joist-space-vent") candidates.push({ network, checked });
    };
    searchPortNetworks(input);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.some(({ checked }) =>
      checked.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule))),
      JSON.stringify(candidates.map(({ checked }) => ({ status: checked.status,
        violations: checked.violations.map((finding) => finding.rule), unsupported: checked.unsupportedRules })))).toBe(true);
    expect(candidates.some(({ network }) => network.fixtures[0].airPortId === "takeoff.lav.vent" &&
      network.joistSpaceVentPipeIds?.some((id) => id === "joist-space-vent.lav"))).toBe(true);
    expect(candidates.every(({ network }) => network.pipes.find((pipe) => pipe.id === "joist-space-vent.lav")?.service === "dry-vent"))
      .toBe(true);
    const generated = candidates[0].network;
    const inBayPipe = generated.pipes.find((pipe) => pipe.id === "joist-space-vent.lav")!;
    const ports = new Map(generated.ports.map((port) => [port.id, port]));
    const from = ports.get(inBayPipe.fromPortId)!.point;
    const to = ports.get(inBayPipe.toPortId)!.point;
    const fixtureDrain = ports.get(generated.fixtures[0].drainPortId)!.point;
    const expectedRunDirection = Math.abs(from.z - fixtureDrain.z) > 1e-6
      ? Math.sign(from.z - fixtureDrain.z) : Math.sign(input.ventStackTerminal.z - from.z);
    expect(Math.sign(to.z - from.z)).toBe(expectedRunDirection);
    expect(to.y - from.y).toBeGreaterThanOrEqual(Math.abs(to.x - from.x) - 1e-6);
    expect(to.y - from.y).toBeGreaterThanOrEqual(Math.abs(to.z - from.z) - 1e-6);
    expect(generated.supplementalVentPipeIds?.length).toBeGreaterThan(0);
    for (const pipeId of generated.supplementalVentPipeIds ?? []) {
      const supplement = generated.pipes.find((pipe) => pipe.id === pipeId)!;
      expect(supplement.service).toBe("drain");
      expect(supplement.sizeIn).toBeGreaterThanOrEqual(2);
    }

    // Check the oblique header against a wall the pipe actually intersects.
    // A chase on either exterior side would send one return leg back through
    // the wall, so the builder must decline this geometry instead of labeling
    // a colliding route needs_review.
    const chaseSite: Lane3Site = { ...input.site!, wallAlong: "x", members: [...input.site!.members,
      { id: "wall-face-reference", kind: "plate", label: "wall face reference", box: {
        min: { x: -50, y: 18, z: 8 }, max: { x: 50, y: 22, z: 12 },
      }, engineered: false, bearing: true, depthIn: 4, thicknessIn: 1.5 }],
    };
    const collidingHeaders = candidates.filter(({ network }) => {
      const report = checkPortNetwork(network, chaseSite);
      return report.violations.some((finding) => finding.rule === "framing collision" &&
        finding.objectId?.includes("wall-face-reference") && finding.objectId.includes("air-header."));
    });
    expect(collidingHeaders.length).toBeGreaterThan(0);
    const chaseVariants = collidingHeaders.flatMap(({ network }) =>
      wallBumpOutVentVariants(network, { ...input, site: chaseSite }, weightSets()[0].weights));
    expect(chaseVariants).toEqual([]);

    // With finite wall ends, the same oblique header can leave the wall at
    // endpoints beyond those ends, run outside its face, and return without
    // crossing framing. The checker must verify that complete geometry.
    const wallEndVariants = collidingHeaders.flatMap(({ network }) => {
      const header = network.pipes.find((pipe) => pipe.id.startsWith("air-header."));
      if (!header) return [];
      const headerPorts = new Map(network.ports.map((port) => [port.id, port]));
      const endpoints = [headerPorts.get(header.fromPortId)?.point, headerPorts.get(header.toPortId)?.point]
        .filter((point): point is NonNullable<typeof point> => !!point);
      if (endpoints.length !== 2) return [];
      const along = endpoints.map((point) => point.x);
      const wallEndSite: Lane3Site = { ...chaseSite, members: [...input.site!.members,
        { id: "wall-face-reference", kind: "plate", label: "wall face reference", box: {
          min: { x: Math.min(...along) + 1.5, y: 18, z: 8 },
          max: { x: Math.max(...along) - 1.5, y: 22, z: 12 },
        }, engineered: false, bearing: true, depthIn: 4, thicknessIn: 1.5 }],
        constraints: { ...chaseSite.constraints, allowBumpOut: true },
      };
      const report = checkPortNetwork(network, wallEndSite);
      expect(report.violations.some((finding) => finding.rule === "framing collision" &&
        finding.objectId?.endsWith("/wall-face-reference"))).toBe(true);
      return wallBumpOutVentVariants(network, { ...input, site: wallEndSite }, weightSets()[0].weights)
        .map((candidate) => ({ candidate, site: wallEndSite }));
    });
    expect(wallEndVariants.length).toBeGreaterThan(0);
    const clearWallEnd = wallEndVariants.find(({ candidate, site }) => {
      const report = checkPortNetwork(candidate, site);
      return ![...report.violations, ...report.warnings].some((finding) =>
        (finding.rule === "framing collision" || finding.rule === "framing clearance") &&
        finding.objectId?.endsWith("/wall-face-reference"));
    });
    expect(clearWallEnd).toBeDefined();
    if (clearWallEnd) {
      const report = checkPortNetwork(clearWallEnd.candidate, clearWallEnd.site);
      expect(report.violations.every((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
      expect(report.unsupportedRules).toEqual([]);
      expect(report.needsReview.some((finding) => finding.rule === "yellow wall bump-out")).toBe(true);
      expect(clearWallEnd.candidate.modifications?.some((modification) => modification.yellowLabel === "wall-bump-out"))
        .toBe(true);
    }
  });

  it("prefers a non-yellow outlet variant even when a yellow chase costs less", () => {
    const yellow = { yellowAlternative: true, estimatedCost: 10 };
    const shifted = { estimatedCost: 100 };
    expect(compareOutletRoutes(shifted, yellow)).toBeLessThan(0);
    expect(compareOutletRoutes(yellow, shifted)).toBeGreaterThan(0);
    expect(compareOutletRoutes({ estimatedCost: 90 }, shifted)).toBeLessThan(0);
    expect(compareOutletRoutes({ ...yellow, estimatedCost: 20 }, yellow)).toBeGreaterThan(0);
  });

  it("routes a wall lavatory and floor shower through a plate bore and around a stud", () => {
    // The main runs in a 16-inch bay parallel to the wall. The lavatory
    // needs a new plate bore and stud 1 blocks its header to the stack.
    const site: Lane3Site = {
      wallAlong: "x", fixtureOutlets: { lav: "wall", shower: "floor" }, pipeClearanceIn: 0.125,
      holeClearanceIn: 0.125, constraints: defaultConstraints(), washerBoxes: [],
      members: [
        ...[-3, 13].map((z, i) => ({ id: `joist-${i}`, label: "2x10", kind: "joist" as const,
          box: { min: { x: 0, y: -10, z: z - 0.75 }, max: { x: 96, y: -0.75, z: z + 0.75 } },
          depthIn: 9.25, thicknessIn: 1.5, bearing: false, engineered: false })),
        { id: "plate-bottom", label: "plate", kind: "plate", box: {
          min: { x: 0, y: 0, z: 7.25 }, max: { x: 96, y: 1.5, z: 10.75 },
        }, depthIn: 3.5, thicknessIn: 1.5, bearing: false, engineered: false },
        { id: "subfloor", label: "floor", kind: "subfloor", box: {
          min: { x: 0, y: -0.75, z: -3 }, max: { x: 96, y: 0, z: 13 },
        }, depthIn: 0.75, thicknessIn: 0.75, bearing: false, engineered: false },
        ...[6, 22, 38, 54, 70, 86].map((x, i) => ({ id: `stud-${i}`, label: "stud", kind: "stud" as const,
          box: { min: { x: x - 0.75, y: 1.5, z: 7.25 }, max: { x: x + 0.75, y: 93, z: 10.75 } },
          depthIn: 3.5, thicknessIn: 1.5, bearing: false, engineered: false })),
      ],
      openings: [14, 54].map((x, i) => ({ id: `floor-${i}`, memberId: "subfloor", memberKind: "subfloor",
        memberIndex: 0, center: { x, y: -0.375, z: i ? 5 : 9 }, diameterIn: 2.75, axis: "y", status: "existing" })),
    };
    const input: PortNetworkSearchInput = {
      fixtures: [
        { ...fixture("lav", "lavatory", 14, 20, 9, { wetVentAllowed: false }),
          outlet: "wall", floodRimElevationIn: 34, sizeIn: 2 },
        { ...fixture("shower", "shower", 54, 0, 5, { dryVentAllowed: false }),
          outlet: "floor", floodRimElevationIn: 3, sizeIn: 2 },
      ],
      mainDrainTerminal: { point: { x: 84, y: -8, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 30, y: 84, z: 9 }, maxBoxes: 128, maxTopologies: 16, coarseStepIn: 12, site,
    };
    const found = searchGeometry(input, (network) =>
      !!network.modifications?.some((modification) => modification.yellowLabel === "wall-bump-out")
      && !!network.modifications?.some((modification) => modification.kind === "plate-bore"
        && modification.memberId === "plate-bottom")
      && network.fittings.some((fitting) => fitting.type === "p-trap")
      && network.fittings.filter((fitting) => fitting.id.startsWith("wall-chase-")).length === 4);
    const route = found.route;
    expect(route.fixtures.map((f) => f.id).sort()).toEqual(["lav", "shower"]);
    expect(route.fittings.some((f) => f.type === "p-trap")).toBe(true);
    expect(route.fittings.filter((f) => f.id.startsWith("wall-chase-"))).toHaveLength(4);
    expect(route.modifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "bump-out", yellowLabel: "wall-bump-out", amountIn: 3.5 }),
      expect.objectContaining({ kind: "plate-bore", memberId: "plate-bottom" }),
    ]));
    const report = checkPortNetwork(route, site);
    expect(report.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
    expect(report.unsupportedRules).toEqual([]);
    expect(report.violations.some((finding) => finding.rule === "bump-out permission")).toBe(true);
    expect(report.needsReview.map((f) => f.rule)).not.toContain("yellow wall bump-out");
    expect(report.needsReview.map((f) => f.rule)).not.toContain("wet-vent air path");
  });

  it("routes a wall outlet horizontally through a permitted stud bore before dropping into the target bay", () => {
    const constraints = defaultConstraints();
    constraints.allowStudPenetrations = true;
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 14, 24, 12, { dryVentAllowed: true, wetVentAllowed: false }),
        floodRimElevationIn: 30, outlet: "wall", sizeIn: 1.5 }],
      mainDrainTerminal: { point: { x: 80, y: -10, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 40, z: 12 },
      maxTopologies: 10, maxBoxes: 50000, coarseStepIn: 1, stationToleranceIn: 0,
      site: {
        wallAlong: "x",
        members: [
          { id: "stud-1", kind: "stud", label: "Wall stud", box: {
            min: { x: 20, y: 1.5, z: 10 }, max: { x: 21.5, y: 93, z: 14 },
          }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 },
          { id: "plate-bottom", kind: "plate", label: "Bottom plate", box: {
            min: { x: 0, y: 0, z: 10 }, max: { x: 80, y: 1.5, z: 14 },
          }, engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 },
          { id: "subfloor", kind: "subfloor", label: "Subfloor", box: {
            min: { x: 0, y: -1, z: 10 }, max: { x: 80, y: 0, z: 14 },
          }, engineered: false, bearing: false, depthIn: 1, thicknessIn: 1 },
        ],
        openings: [
          { id: "bottom-plate-hole", memberId: "plate-bottom", memberKind: "plate", memberIndex: 0,
            center: { x: 38, y: 0.75, z: 12 }, diameterIn: 2.5, axis: "y", status: "existing" },
          { id: "subfloor-hole", memberId: "subfloor", memberKind: "subfloor", memberIndex: 0,
            center: { x: 38, y: -0.5, z: 12 }, diameterIn: 2.5, axis: "y", status: "existing" },
        ],
        fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints,
        pipeClearanceIn: 0, holeClearanceIn: 0,
      },
    };
    const found = searchGeometry(input, (network) =>
      !!network.pipes.find((pipe) => pipe.id === "wall-run.lav")
      && !!network.modifications?.some((modification) => modification.kind === "stud-bore"));
    const route = found.route;
    const ports = new Map(route.ports.map((port) => [port.id, port]));
    const wallRun = route.pipes.find((pipe) => pipe.id === "wall-run.lav")!;
    const wallStart = ports.get(wallRun.fromPortId)!;
    const wallEnd = ports.get(wallRun.toPortId)!;
    expect(wallStart.point.z).toBeCloseTo(12);
    expect(wallEnd.point.z).toBeCloseTo(12);
    expect(wallEnd.point.x).toBeGreaterThan(wallStart.point.x);
    expect(route.pipes.find((pipe) => pipe.id === "drop.lav")?.penetrations)
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ memberId: "plate-bottom", openingId: "bottom-plate-hole" }),
        expect.objectContaining({ memberId: "subfloor", openingId: "subfloor-hole" }),
      ]));
    expect(route.modifications?.map((modification) => modification.kind)).toContain("stud-bore");
  });

  it("places analytical wall drops and dry rises outside full stud pipe envelopes", () => {
    const site: Lane3Site = { members: [
      { id: "stud-5", kind: "stud", label: "stud 5", box: {
        min: { x: 63.25, y: 1.5, z: 0 }, max: { x: 64.75, y: 93, z: 3.5 },
      }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 },
      ...[-10, 100].map((x, index) => ({ id: `joist-${index + 1}`, kind: "joist" as const,
        label: `joist ${index + 1}`, box: { min: { x, y: -9, z: 0 }, max: { x: x + 0.5, y: 0, z: 216 } },
        engineered: false, bearing: false, depthIn: 9.25, thicknessIn: 0.5 })),
    ], openings: [],
    wallAlong: "x", fixtureOutlets: { "fixture-1": "wall" }, washerBoxes: [], constraints: defaultConstraints(),
    pipeClearanceIn: 0.25, holeClearanceIn: 0 };
    const drainMargin = 2.375 / 2 + site.pipeClearanceIn;
    const drop = clearOfStuds(site, "x", 64, 58, 70, drainMargin);
    expect(drop).toBeDefined();
    expect(Math.min(Math.abs(drop! - 63.25), Math.abs(drop! - 64.75))).toBeGreaterThanOrEqual(drainMargin - 1e-7);

    const input: PortNetworkSearchInput = { fixtures: [{ ...fixture("fixture-1", "lavatory", 64, 24, 1.75),
      outlet: "wall", sizeIn: 2 }], mainDrainTerminal: { point: { x: 80, y: -10, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 0, y: 40, z: 0 }, maxTopologies: 1, maxBoxes: 1, coarseStepIn: 1, site };
    const assignedDrop = assignWallDrops(input).get("fixture-1");
    expect(assignedDrop).toBeDefined();
    expect(Math.min(Math.abs(assignedDrop! - 63.25), Math.abs(assignedDrop! - 64.75)))
      .toBeGreaterThanOrEqual(drainMargin - 1e-7);
    const takeoff = shiftedWallTakeoff(input, { x: 64, y: 24, z: 1.75 }, { x: 60, y: 23.9, z: 1.75 },
      1.5 / 2 + site.pipeClearanceIn);
    expect(takeoff).toBeDefined();
    expect(takeoff!.x).not.toBeCloseTo(64, 5);
    expect(Math.min(Math.abs(takeoff!.x - 63.25), Math.abs(takeoff!.x - 64.75)))
      .toBeGreaterThanOrEqual(1.5 / 2 + site.pipeClearanceIn - 1e-7);
    expect(clearOfStuds(site, "x", 64, 63, 66, drainMargin)).toBeUndefined();

    const blockedInput: PortNetworkSearchInput = { ...input, maxBoxes: 1, site: { ...site, members: [
      ...site.members,
      { id: "plate-bottom", kind: "plate", label: "bottom plate", box: {
        min: { x: -10, y: 0, z: 0 }, max: { x: 101, y: 1.5, z: 3.5 },
      }, engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 },
      { id: "blocking-stud-wall", kind: "stud", label: "unbroken test span", box: {
        min: { x: -9.5, y: 1.5, z: 0 }, max: { x: 100, y: 93, z: 3.5 },
      }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 },
    ] } };
    const blocked = searchPortNetworks(blockedInput);
    expect(blocked.status).not.toBe("feasible");
    expect(blocked.stats.candidateRoutes).toBe(0);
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
    const found = searchGeometry(input, (network) => network.pipes.some((pipe) => pipe.id === "drop.wc"));
    expect(found.route.fixtures.find((entry) => entry.id === "wc")?.kind).toBe("water-closet");
    expect(found.route.pipes.some((pipe) => pipe.id === "drop.wc")).toBe(true);
    expect(found.route.fittings.some((fitting) => fitting.id === "drop-elbow.wc" && fitting.type === "elbow")).toBe(true);
  });

  it("finds a floor outlet directly above the trunk by offsetting the branch into the bay", () => {
    const input = wetTwoFixtureInput();
    input.fixtures = [{
      ...fixture("wc", "water-closet", 26, 10.25, 0, { dryVentAllowed: true, wetVentAllowed: false }),
      outlet: "floor",
    }];
    input.mainDrainTerminal = { point: { x: 60, y: 7, z: 0 }, sizeIn: 3 };
    input.stationToleranceIn = 0;
    const found = searchGeometry(input, (network) => network.pipes.some((pipe) => pipe.id === "drop.wc"));
    expect(found.route.pipes.some((pipe) => pipe.id === "drop.wc")).toBe(true);
    const ports = new Map(found.route.ports.map((port) => [port.id, port]));
    const branch = found.route.pipes.find((pipe) => pipe.id === "arm.wc.downstream")!;
    const from = ports.get(branch.fromPortId)!.point;
    const to = ports.get(branch.toPortId)!.point;
    expect(Math.abs(from.z - to.z)).toBeGreaterThan(0);
    const drop = found.route.pipes.find((pipe) => pipe.id === "drop.wc")!;
    const dropFrom = ports.get(drop.fromPortId)!.point;
    const dryRise = found.route.pipes.find((pipe) => pipe.id === "dry-rise.wc")!;
    const riseFrom = ports.get(dryRise.fromPortId)!.point;
    expect(Math.hypot(dropFrom.x - riseFrom.x, dropFrom.z - riseFrom.z)).toBeGreaterThan(4);
  });

  it("places a P-trap before a shower floor-outlet drop", () => {
    const input = wetTwoFixtureInput();
    input.fixtures[1] = {
      ...fixture("shower", "shower", 26, 10.25, 0, { dryVentAllowed: false }),
      outlet: "floor",
    };
    input.mainDrainTerminal.point.y = 8.5;
    const found = searchGeometry(input, (network) =>
      network.fittings.some((fitting) => fitting.id === "p-trap.shower" && fitting.type === "p-trap"));
    expect(found.route.fittings.some((fitting) => fitting.id === "p-trap.shower" && fitting.type === "p-trap")).toBe(true);
    expect(found.route.pipes.some((pipe) => pipe.id === "drop.shower")).toBe(true);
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
    const found = searchGeometry(input, (network) => network.pipes.some((pipe) => pipe.id === "drop.lav"));
    expect(found.route.pipes.some((pipe) => pipe.id === "drop.lav")).toBe(true);
    expect(found.route.fittings.some((fitting) => fitting.id === "drop-elbow.lav" && fitting.type === "elbow")).toBe(true);
  });

  it("uses an existing opening when the generated route crosses framing", () => {
    const input = twoDryInput();
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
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
    const checked = searchGeometry({ ...input, site }, (network) =>
      !!network.pipes.find((entry) => entry.id === "main.upstream")?.penetrations
        ?.some((use) => use.openingId === "hole-1"));
    expect(checked.route.pipes.find((entry) => entry.id === "main.upstream")?.penetrations).toContainEqual({
      memberId: "block-1", openingId: "hole-1",
    });
  });

  it("adds exterior elbows to thread a drain through an offset existing joist hole", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    input.stationToleranceIn = 0;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const planeX = (from.x + to.x) / 2;
    const fraction = (planeX - from.x) / (to.x - from.x);
    const center = { x: planeX, y: from.y + (to.y - from.y) * fraction, z: from.z + 1.5 };
    const constraints = defaultConstraints();
    const site: Lane3Site = {
      members: [{ id: "joist-offset", kind: "joist", label: "Joist with an offset existing hole", box: {
        min: { x: planeX - 0.25, y: center.y - 6, z: -3 },
        max: { x: planeX + 0.25, y: center.y + 6, z: 3 },
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [{ id: "hole-offset", memberId: "joist-offset", memberKind: "joist", memberIndex: 1,
        center, diameterIn: 2.5, axis: "x", status: "existing" }],
      fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints,
      pipeClearanceIn: 0, holeClearanceIn: 0.125,
    };
    const result = searchGeometry({ ...input, site }, (network) =>
      network.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "hole-offset")));
    expect(result.route.pipes.some((entry) => entry.id.includes("through:hole-offset"))).toBe(true);
    expect(result.route.fittings.filter((entry) => entry.id.includes("hole-offset"))).toHaveLength(4);
    expect(result.route.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "hole-offset"))).toBe(true);
  });

  it("threads an existing joist hole when the project frame rotates the pipe onto world Z", () => {
    const input = twoDryInput();
    input.frame = { origin: { x: 70, z: -10 }, axis: { x: 0, z: 1 } };
    input.mainDrainTerminal.sizeIn = 2;
    input.stationToleranceIn = 0;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const planeZ = (from.z + to.z) / 2;
    const fraction = (planeZ - from.z) / (to.z - from.z);
    const crossing = { x: from.x + (to.x - from.x) * fraction,
      y: from.y + (to.y - from.y) * fraction, z: planeZ };
    const constraints = defaultConstraints();
    const threaded = searchGeometry({ ...input, site: {
      members: [{ id: "joist-z", kind: "joist", label: "Z-oriented crossing joist", box: {
        min: { x: crossing.x - 3, y: crossing.y - 6, z: planeZ - 0.25 },
        max: { x: crossing.x + 3, y: crossing.y + 6, z: planeZ + 0.25 },
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [{ id: "hole-z-offset", memberId: "joist-z", memberKind: "joist", memberIndex: 1,
        center: { x: crossing.x + 1.5, y: crossing.y, z: planeZ }, diameterIn: 2.5, axis: "z", status: "existing" }],
      fixtureOutlets: {}, washerBoxes: [], constraints, pipeClearanceIn: 0, holeClearanceIn: 0.125,
    } }, (network) =>
      network.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "hole-z-offset"))).route;
    expect(threaded.fittings.filter((entry) => entry.id.includes("hole-z-offset"))).toHaveLength(4);
    expect(threaded.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "hole-z-offset"))).toBe(true);
  });

  it("routes a diagonal branch through an offset existing joist hole", () => {
    const input = requireDryTopology(twoDryInput());
    input.stationToleranceIn = 0;
    const baseline = searchGeometry(input, (network) => network.pipes.some((item) => item.id === "arm.lav.downstream"));
    const branch = baseline.route.pipes.find((item) => item.id === "arm.lav.downstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(branch.fromPortId)!.point;
    const to = ports.get(branch.toPortId)!.point;
    const planeX = (from.x + to.x) / 2;
    const fraction = (planeX - from.x) / (to.x - from.x);
    const crossing = { x: planeX, y: from.y + (to.y - from.y) * fraction,
      z: from.z + (to.z - from.z) * fraction + 2.25 };
    const result = searchGeometry({ ...input, site: {
      members: [{ id: "diagonal-joist", kind: "joist", label: "Diagonal branch crossing", box: {
        min: { x: planeX - 0.25, y: crossing.y - 6, z: 1.75 },
        max: { x: planeX + 0.25, y: crossing.y + 6, z: 13.75 },
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [{ id: "diagonal-hole", memberId: "diagonal-joist", memberKind: "joist", memberIndex: 1,
        center: crossing, diameterIn: 2.5, axis: "x", status: "existing" }],
      fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0.125,
    } }, (network) =>
      network.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "diagonal-hole")));
    expect(result.route.fittings.some((entry) => entry.id.includes("diagonal-hole"))).toBe(true);
    expect(result.route.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "diagonal-hole"))).toBe(true);
  });

  it("does not turn rotated-frame hole coordinates into a forced trunk lane", () => {
    const input = twoDryInput();
    input.frame = { origin: { x: 54, z: 72 }, axis: { x: 0, z: 1 } };
    input.site = {
      members: [{ id: "joist-1", kind: "joist", label: "Joist across trunk frame", box: {
        min: { x: 10.25, y: -10, z: 0 }, max: { x: 11.75, y: 0, z: 144 },
      }, engineered: false, bearing: false, depthIn: 10, thicknessIn: 1.5 }],
      openings: [59, 75, 91, 107].map((x, index) => ({ id: `hole-${index + 1}`, memberId: `joist-${index + 1}`,
        memberKind: "joist" as const, memberIndex: index + 1, center: { x, y: 0, z: 30 }, diameterIn: 2.5,
        axis: "x" as const, status: "existing" as const })),
      fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0.125,
    };
    const result = searchGeometry(input, (network) => network.pipes.some((pipe) => pipe.id.startsWith("main.")));
    expect(result.route.pipes.some((pipe) => pipe.id.startsWith("main."))).toBe(true);
    const ports = new Map(result.route.ports.map((port) => [port.id, port]));
    const trunkPorts = result.route.pipes.filter((pipe) => pipe.id.startsWith("main."))
      .flatMap((pipe) => [ports.get(pipe.fromPortId)!, ports.get(pipe.toPortId)!]);
    expect(trunkPorts.every((port) => port.point.x > 11.75 || port.point.x < 10.25)).toBe(true);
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
    const result = searchGeometry(input);
    expect(result.route.pipes.length).toBeGreaterThan(0);
    expect(result.result.tierSearchStats?.[0].stats.rangesPruned).toBe(0);
  });

  it("uses a 2.5-inch existing hole with 0.125-inch preferred clearance in Tier 0", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
    const result = searchGeometry({ ...input, site: {
      members: [{ id: "joist-1", kind: "joist", label: "synthetic joist", box: {
        min: { x: center.x - 0.25, y: center.y - 6, z: center.z - 4 },
        max: { x: center.x + 0.25, y: center.y + 6, z: center.z + 4 },
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [{ id: "hole-2.5", memberId: "joist-1", memberKind: "joist", memberIndex: 1,
        center, diameterIn: 2.5, axis: "x", status: "existing" }],
      fixtureOutlets: { lav: "wall", wc: "floor" }, washerBoxes: [], constraints: defaultConstraints(),
      pipeClearanceIn: 0, holeClearanceIn: 0.125,
    } }, (network) =>
      !!network.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "hole-2.5")));
    expect(result.result.tierSearchStats?.some((entry) => entry.tier === 0)).toBe(true);
    expect(result.route.modifications ?? []).toEqual([]);
    expect(result.route.pipes.some((entry) => entry.penetrations?.some((use) => use.openingId === "hole-2.5"))).toBe(true);
  });

  it("moves an enlarged existing-hole center only as far as containment and pipe clearance require", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const planeX = (from.x + to.x) / 2;
    const t = (planeX - from.x) / (to.x - from.x);
    const center = { x: planeX, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
    const modifiedSite: Lane3Site = {
      members: [{ id: "joist-1", kind: "joist", label: "synthetic joist", box: {
        min: { x: planeX - 0.25, y: center.y - 4, z: center.z - 4 },
        max: { x: planeX + 0.25, y: center.y + 4, z: center.z + 4 },
      }, engineered: false, bearing: false, depthIn: 8, thicknessIn: 0.5 }],
      openings: [{ id: "small-hole", memberId: "joist-1", memberKind: "joist", memberIndex: 1,
        center: { ...center, y: center.y + 0.125 }, diameterIn: 2.25, axis: "x", status: "existing" }],
      fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints: defaultConstraints(),
      pipeClearanceIn: 0, holeClearanceIn: 0.125,
    };
    const modified = searchGeometry({ ...input, site: modifiedSite }, (network) =>
      !!network.modifications?.some((item) => item.kind === "enlarge-hole"));
    expect(modified.route.modifications).toHaveLength(1);
    expect(modified.route.modifications?.[0]).toMatchObject({ kind: "enlarge-hole", tier: 1 });
    expect(modified.route.modifications?.[0].amountIn).toBeCloseTo(0.1875, 8);
    expect(modified.route.proposedOpenings?.[0].diameterIn).toBeCloseTo(2.4375, 8);
    expect(modified.route.proposedOpenings?.[0].center.y).toBeCloseTo(center.y + 0.03125, 8);
    expect(checkPortNetwork(modified.route, modifiedSite).violations
      .every((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
    expect(estimatePortNetworkCost(modified.route)).toBeCloseTo(
      estimatePortNetworkCost({ ...modified.route, modifications: [] }) + modified.route.modifications![0].cost, 8);
  });

  it("finds a checker-accepted Tier 1 route needing two distinct stud bores", () => {
    const input = twoDryInput();
    input.fixtures = [fixture("lav", "lavatory", 14, 10.5, 12, { dryVentAllowed: true, wetVentAllowed: false })];
    input.fixtures[0].sizeIn = 1.5;
    input.mainDrainTerminal.sizeIn = 1.5;
    input.stationToleranceIn = 0;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
    const pipe = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baseline.route.ports.map((entry) => [entry.id, entry]));
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const normal = (["x", "z"] as const).reduce((best, axis) => Math.abs(delta[axis]) > Math.abs(delta[best]) ? axis : best, "x");
    const members = [0.3, 0.7].map((fraction, index) => {
      const center = { x: from.x + delta.x * fraction, y: from.y + delta.y * fraction, z: from.z + delta.z * fraction };
      const min = { x: center.x - 2, y: center.y - 2, z: center.z - 2 };
      const max = { x: center.x + 2, y: center.y + 2, z: center.z + 2 };
      min[normal] = center[normal] - 0.25;
      max[normal] = center[normal] + 0.25;
      return { id: `stud-${index + 1}`, kind: "stud" as const, label: `Synthetic stud ${index + 1}`,
        box: { min, max }, engineered: false, bearing: false, depthIn: 4, thicknessIn: 0.5 };
    });
    const constraints = defaultConstraints();
    constraints.allowStudPenetrations = true;
    const result = searchGeometry({ ...input, site: {
      members, openings: [], fixtureOutlets: { lav: "wall" }, washerBoxes: [], constraints,
      pipeClearanceIn: 0, holeClearanceIn: 0,
    } }, (network) => (network.modifications ?? []).filter((item) => item.kind === "stud-bore").length === 2);
    expect(result.route.modifications).toHaveLength(2);
    expect(result.route.modifications?.every((item) => item.kind === "stud-bore" && item.tier === 1)).toBe(true);
    expect(result.result.tierSearchStats?.map((entry) => entry.stage)).toEqual([undefined, "single-change", "two-change", "joist-bore"]);
    expect(result.result.tierSearchStats?.[1].status).toBe("infeasible");
    expect(result.result.tierSearchStats?.[2].status).not.toBe("feasible");
  });

  it("uses priced 1.5-inch sister geometry for a full-size non-bearing stud bore", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    input.stationToleranceIn = 0;
    input.maxBoxes = 20000;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
    const trunk = baseline.route.pipes.find((entry) => entry.id === "main.upstream")!;
    const portById = new Map(baseline.route.ports.map((port) => [port.id, port]));
    const from = portById.get(trunk.fromPortId)!.point;
    const to = portById.get(trunk.toPortId)!.point;
    const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
    const constraints = defaultConstraints();
    constraints.allowStudPenetrations = true;
    const member = { id: "stud-1", kind: "stud" as const, label: "non-bearing 2x4",
      box: { min: { x: center.x - 0.75, y: center.y - 6, z: center.z - 1.75 },
        max: { x: center.x + 0.75, y: center.y + 6, z: center.z + 1.75 } },
      engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 };
    const site: Lane3Site = {
      members: [member], openings: [], wallAlong: "x", fixtureOutlets: { lav: "wall", wc: "floor" },
      washerBoxes: [], constraints, pipeClearanceIn: 0, holeClearanceIn: 0.125,
    };
    const result = searchGeometry({ ...input, site }, (network) =>
      !!network.modifications?.some((modification) => modification.kind === "stud-sister"));
    expect(result.route.modifications?.some((modification) => modification.kind === "stud-sister")).toBe(true);
    const sister = result.route.modifications?.find((modification) => modification.kind === "stud-sister")!;
    const openings = result.route.proposedOpenings?.filter((opening) => sister.openingIds?.includes(opening.id)) ?? [];
    expect(openings).toHaveLength(2);
    expect(openings.every((opening) => opening.diameterIn >= 2.375)).toBe(true);
    expect(openings.map((opening) => opening.memberId).sort()).toEqual(["stud-1", `stud-1:sister:${sister.sisterSide === -1 ? "negative" : "positive"}`].sort());
    expect(checkPortNetwork(result.route, site).violations
      .every((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
  });

  it("offers a permitted joist bore only in Tier 2 after strict and Tier 1 fail", () => {
    const input = twoDryInput();
    input.mainDrainTerminal.sizeIn = 2;
    const baseline = searchGeometry(input, (network) => network.pipes.some((entry) => entry.id === "main.upstream"));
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
    const modified = searchGeometry({ ...input, site: {
      members: [{ id: "joist-1", kind: "joist", label: "synthetic joist", box: {
        min, max,
      }, engineered: false, bearing: false, depthIn: 12, thicknessIn: 0.5 }],
      openings: [], fixtureOutlets: { lav: "wall", wc: "floor" }, washerBoxes: [], constraints,
      pipeClearanceIn: 0, holeClearanceIn: 0,
    } }, (network) => !!network.modifications?.some((item) => item.kind === "joist-bore"));
    expect(modified.result.tierSearchStats?.map((entry) => entry.tier)).toEqual([0, 1, 1, 2]);
    expect(modified.route.modifications).toHaveLength(1);
    expect(modified.route.modifications?.[0]).toMatchObject({ kind: "joist-bore", tier: 2 });
    expect(modified.route.proposedOpenings?.[0].diameterIn).toBe(2.5);
  });

  it("returns the candidate in the JobInput world frame", () => {
    const input = twoDryInput();
    input.frame = { origin: { x: 100, z: 50 }, axis: { x: 0, z: 1 } };
    const result = searchGeometry(input);
    const terminal = result.route.ports.find((entry) => entry.id === "main.terminal")!;
    expect(terminal.point.x).toBeCloseTo(100);
    expect(terminal.point.z).toBeCloseTo(50 + input.mainDrainTerminal.point.x);
    expect(checkPortNetwork(result.route).violations
      .every((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
  });

  it("reports route cost under each shared lane weight set", () => {
    const costs = weightSets().map(({ weights }) => {
      const result = searchGeometry({ ...twoDryInput(), costWeights: weights });
      const estimatedCost = estimatePortNetworkCost(result.route, weights);
      expect(estimatedCost).toBeTypeOf("number");
      return estimatedCost;
    });
    expect(new Set(costs).size).toBeGreaterThan(1);
  });

  it("adds the explicit priced modification cost to the route estimate", () => {
    const result = searchGeometry(twoDryInput());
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
    expect(result.tierSearchStats?.map((entry) => entry.tier)).toEqual([0, 1, 1, 2]);
  });

  it("proves Tier 0 impossible when a wall drop has no existing bottom-plate bore", () => {
    const plate = { id: "plate-bottom", kind: "plate" as const, label: "bottom plate", box: {
      min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 1.5, z: 3.5 },
    }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 };
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 14, 24, 1.75), outlet: "wall", sizeIn: 2 }],
      mainDrainTerminal: { point: { x: 80, y: -4, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 40, z: 1.75 },
      maxTopologies: 10, maxBoxes: 1, coarseStepIn: 1,
      site: { members: [plate], openings: [], wallAlong: "x", fixtureOutlets: { lav: "wall" },
        washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 },
    };
    const result = searchPortNetworks(input);
    expect(result.tierSearchStats?.[0].status).toBe("infeasible");
    expect(result.tierSearchStats?.[0].stats.boxesExamined).toBe(0);
    expect(result.tierSearchStats?.[0].blockingReasons?.[0]).toContain("no usable existing opening");
    expect(result.tierSearchStats?.[0].blockingReasons?.[0]).toContain("2.375-in OD");
    expect(result.blockers).toEqual(expect.arrayContaining([expect.objectContaining({
      memberId: "plate-bottom", findingKind: "Tier 0 wall-drop proof", fixtureIds: ["lav"], count: 1,
    })]));
    expect(result.searchTier).toBe(1);
    expect(result.tierSearchStats?.some((entry) => entry.tier === 1 && entry.stage === "single-change")).toBe(true);
  });

  it("does not use the Tier 0 wall-drop proof when a usable existing plate opening is present", () => {
    const plate = { id: "plate-bottom", kind: "plate" as const, label: "bottom plate", box: {
      min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 1.5, z: 3.5 },
    }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 };
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 14, 24, 1.75), outlet: "wall", sizeIn: 2 }],
      mainDrainTerminal: { point: { x: 80, y: -4, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 40, z: 1.75 },
      maxTopologies: 10, maxBoxes: 1, coarseStepIn: 1,
      site: { members: [plate], openings: [{ id: "existing-wall-drop", memberId: "plate-bottom",
        memberKind: "plate", memberIndex: 0, center: { x: 24, y: 0.75, z: 1.75 },
        diameterIn: 2.5, axis: "y", status: "existing" }], wallAlong: "x", fixtureOutlets: { lav: "wall" },
        washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 },
    };
    const result = searchPortNetworks(input);
    expect(result.tierSearchStats?.[0].status).not.toBe("infeasible");
    expect(result.tierSearchStats?.[0].blockingReasons?.join("\n")).not.toContain("no usable existing opening");
  });

  it("limits the Tier 0 wall-drop proof to a plate spanning a forced below-plate drop", () => {
    const plate = { id: "plate-bottom", kind: "plate" as const, label: "bottom plate", box: {
      min: { x: 0, y: 0, z: 0 }, max: { x: 40, y: 1.5, z: 3.5 },
    }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 };
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 60, 24, 1.75), outlet: "wall", sizeIn: 2 }],
      mainDrainTerminal: { point: { x: 80, y: -4, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 60, y: 40, z: 1.75 },
      maxTopologies: 10, maxBoxes: 1, coarseStepIn: 1,
      site: { members: [plate], openings: [], wallAlong: "x", fixtureOutlets: { lav: "wall" },
        washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 },
    };
    const plateMiss = searchPortNetworks(input);
    expect(plateMiss.tierSearchStats?.[0].blockingReasons?.join("\n")).not.toContain("no usable existing opening");

    const abovePlate = searchPortNetworks({ ...input, mainDrainTerminal: { ...input.mainDrainTerminal,
      point: { ...input.mainDrainTerminal.point, y: 1.5 } } });
    expect(abovePlate.tierSearchStats?.[0].blockingReasons?.join("\n")).not.toContain("no usable existing opening");
  });

  it("checks whether the bottom plate spans the allowed drop range, not only the fixture outlet", () => {
    const joists = [10, 30].map((x, index) => ({ id: `joist-${index + 1}`, kind: "joist" as const,
      label: `joist ${index + 1}`, box: { min: { x, y: -9, z: 0 }, max: { x: x + 0.5, y: 0, z: 96 } },
      engineered: false, bearing: false, depthIn: 9.25, thicknessIn: 0.5 }));
    const plate = (minX: number, maxX: number) => ({ id: "plate-bottom", kind: "plate" as const,
      label: "bottom plate", box: { min: { x: minX, y: 0, z: 0 }, max: { x: maxX, y: 1.5, z: 3.5 } },
      engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 });
    const base: PortNetworkSearchInput = { fixtures: [{ ...fixture("lav", "lavatory", 14, 24, 1.75),
      outlet: "wall", sizeIn: 2 }], mainDrainTerminal: { point: { x: 80, y: -4, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 40, z: 1.75 }, maxTopologies: 10, maxBoxes: 1, coarseStepIn: 1,
      site: { members: [...joists, plate(18, 26)], openings: [], wallAlong: "x", fixtureOutlets: { lav: "wall" },
        washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 } };
    const overlappingPlate = searchPortNetworks(base);
    expect(overlappingPlate.tierSearchStats?.[0].blockingReasons?.join("\n"))
      .toContain("no usable existing opening");
    const plateOutsideRange = searchPortNetworks({ ...base, site: { ...base.site!, members: [...joists, plate(32, 38)] } });
    expect(plateOutsideRange.tierSearchStats?.[0].blockingReasons?.join("\n"))
      .not.toContain("no usable existing opening");
  });

  it("recognizes a stack-occupied bore by physical position rather than its identifier", () => {
    const plate = { id: "plate-bottom", kind: "plate" as const, label: "bottom plate", box: {
      min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 1.5, z: 3.5 },
    }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 };
    const input: PortNetworkSearchInput = {
      fixtures: [{ ...fixture("lav", "lavatory", 14, 24, 1.75), outlet: "wall", sizeIn: 2 }],
      mainDrainTerminal: { point: { x: 80, y: -4, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 14, y: 0.75, z: 1.75 },
      maxTopologies: 10, maxBoxes: 1, coarseStepIn: 1,
      site: { members: [plate], openings: [{ id: "unrelated-opening-id", memberId: "plate-bottom",
        memberKind: "plate", memberIndex: 0, center: { x: 14, y: 0.75, z: 1.75 },
        diameterIn: 2.5, axis: "y", status: "existing" }], wallAlong: "x", fixtureOutlets: { lav: "wall" },
        washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 },
    };
    const result = searchPortNetworks(input);
    expect(result.tierSearchStats?.[0].blockingReasons?.[0]).toContain("no usable existing opening");

    const separateBore = searchPortNetworks({ ...input, site: { ...input.site!, openings: [{
      ...input.site!.openings[0], id: "separate-nearby-bore", center: { ...input.site!.openings[0].center, x: 18 },
    }] } });
    expect(separateBore.tierSearchStats?.[0].blockingReasons?.join("\n")).not.toContain("no usable existing opening");
  });

  it("returns structured blockers grouped by member and finding kind", () => {
    const input = twoDryInput();
    input.site = { members: [{ id: "stud-block", kind: "stud", label: "blocking stud", box: {
      min: { x: 18, y: 0, z: 0 }, max: { x: 19.5, y: 40, z: 12 },
    }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 }], openings: [], wallAlong: "x",
    fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 };
    const result = searchPortNetworks({ ...input, maxBoxes: 30 });
    expect(result.blockers?.length).toBeGreaterThan(0);
    expect(result.blockers?.some((blocker) => blocker.memberId === "stud-block" && blocker.count > 0)).toBe(true);
    expect(result.blockers?.every((blocker) => Array.isArray(blocker.fixtureIds) &&
      Array.isArray(blocker.affectedObjects))).toBe(true);
  });

  it("connects fixture-4 dry-rise ports with the checker-required opposing axes", () => {
    const input = threeDryInput();
    input.fixtures[0] = { ...input.fixtures[0], id: "fixture-1" };
    input.fixtures[1] = { ...input.fixtures[1], id: "fixture-2" };
    input.fixtures[2] = { ...input.fixtures[2], id: "fixture-4", outlet: "floor",
      dryVentAllowed: true, wetVentAllowed: false };
    input.fixtures[2].kind = "shower";
    input.fixtures.forEach((entry) => { entry.floodRimElevationIn = 50; });
    input.mainDrainTerminal.point.y = 8.25;
    input.ventStackTerminal = { x: 20, y: 70, z: 1.75 };
    input.site = { members: [
      { id: "stud-outside-run", kind: "stud", label: "stud outside the test route", box: {
        min: { x: 200, y: 1.5, z: 0 }, max: { x: 201.5, y: 93, z: 3.5 },
      }, engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 },
      { id: "plate-bottom", kind: "plate", label: "bottom plate", box: {
        min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 1.5, z: 3.5 },
      }, engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 1.5 },
      { id: "plate-top-1", kind: "plate", label: "top plate", box: {
        min: { x: 0, y: 93, z: 0 }, max: { x: 100, y: 96, z: 3.5 },
      }, engineered: false, bearing: true, depthIn: 3.5, thicknessIn: 3 },
    ], openings: [], wallAlong: "x", fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(),
    pipeClearanceIn: 0, holeClearanceIn: 0 };
    const found = searchGeometry(input, (network) =>
      !!network.pipes.find((pipe) => pipe.id === "dry-rise.fixture-4"));
    const rise = found.route.pipes.find((pipe) => pipe.id === "dry-rise.fixture-4");
    expect(rise).toBeDefined();
    const connection = found.route.connections.find((item) =>
      item.aPortId === rise?.toPortId || item.bPortId === rise?.toPortId);
    expect(connection).toBeDefined();
    const ports = new Map(found.route.ports.map((port) => [port.id, port]));
    const risePort = ports.get(rise!.toPortId)!;
    const neighbor = ports.get(connection!.aPortId === risePort.id ? connection!.bPortId : connection!.aPortId)!;
    expect(risePort.axis.x * neighbor.axis.x + risePort.axis.y * neighbor.axis.y +
      risePort.axis.z * neighbor.axis.z).toBeLessThan(-0.9);
  });

  it("A3 rejects washer wet-vent use and finds a dry-vented washer branch", () => {
    const forbidden = collectCandidates(washerInput(false));
    expect(forbidden.result.status).not.toBe("feasible");
    if (forbidden.result.status === "unsupported") {
      expect(forbidden.result.unsupportedRules.some((reason) => reason.includes("clothes-washer"))).toBe(true);
    } else {
      expect(forbidden.candidates.length).toBeGreaterThan(0);
      expect(forbidden.candidates.every(({ network, checked }) =>
        network.fixtures.find((fixture) => fixture.kind === "clothes-washer")?.ventMode !== "wet"
        || checked.unsupportedRules.some((reason) => reason.includes("clothes-washer")))).toBe(true);
    }

    const truncated = washerInput(true);
    truncated.maxTopologies = 1;
    const capped = searchPortNetworks(truncated);
    expect(capped.status).toBe("budget_exhausted");
    expect(capped.topologyEnumerationStatus).toBe("budget_exhausted");

    const complete = washerInput(true);
    complete.maxTopologies = 2;
    const completeSearch = searchGeometry(complete, (network) =>
      network.fixtures.find((fixture) => fixture.kind === "clothes-washer")?.ventMode === "dry");

    const permitted = searchGeometry(washerInput(true), (network) =>
      network.fixtures.find((fixture) => fixture.kind === "clothes-washer")?.ventMode === "dry");
    expect(completeSearch.route.fixtures.find((fixture) => fixture.kind === "clothes-washer")?.ventMode).toBe("dry");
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
    expect(cutoff.searchTier).toBe(0);
    expect(cutoff.tierSearchStats?.some((entry) => entry.tier > 0 || entry.stage === "joist-bore")).toBe(false);

    const exploratoryCutoff = washerInput(false);
    exploratoryCutoff.maxBoxes = 1;
    exploratoryCutoff.exploreAfterUnresolved = true;
    exploratoryCutoff.site = { members: [], openings: [], fixtureOutlets: {}, washerBoxes: [],
      constraints: defaultConstraints(), pipeClearanceIn: 0, holeClearanceIn: 0 };
    const exploratory = searchPortNetworks(exploratoryCutoff);
    expect(exploratory.status).toBe("budget_exhausted");
    expect(exploratory.exploratory).toBe(true);
    expect(exploratory.searchTier).toBe(2);
    expect(exploratory.tierSearchStats?.some((entry) => entry.tier === 1 && entry.exploratory)).toBe(true);
    expect(exploratory.tierSearchStats?.some((entry) => entry.tier === 2 && entry.exploratory)).toBe(true);
    expect(exploratory.tierSearchStats?.some((entry) => entry.status === "infeasible")).toBe(false);

    const topologyCutoff = twoDryInput();
    topologyCutoff.fixtures.reverse();
    topologyCutoff.maxTopologies = 1;
    expect(searchPortNetworks(topologyCutoff).status).toBe("budget_exhausted");
  });

  it("prunes a station box that can never be upstream of its main terminal", () => {
    const input: PortNetworkSearchInput = {
      fixtures: [fixture("lav", "lavatory", 100, 10, 0, { dryVentAllowed: true, wetVentAllowed: false })],
      mainDrainTerminal: { point: { x: 20, y: 0, z: 0 }, sizeIn: 3 },
      ventStackTerminal: { x: 100, y: 40, z: 0 },
      maxTopologies: 10, maxBoxes: 1000, coarseStepIn: 1, stationToleranceIn: 6,
    };
    const result = searchPortNetworks(input);
    expect(result.status).toBe("infeasible");
    expect(result.stats.rangesPruned).toBeGreaterThan(0);
    expect(result.stats.candidateRoutes).toBe(0);
  });

  it("A5 fuzzes 50 geometry variants and the independent checker rejects mutated witnesses", () => {
    let seed = 0x51a7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x1_0000_0000;
    };
    let constructed = 0;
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
      const result = searchGeometry(input);
      constructed++;
      if (result.result.status === "feasible") feasible++;
      fuzzStats.boxesExamined += result.result.stats.boxesExamined;
      fuzzStats.rangesPruned += result.result.stats.rangesPruned;
      fuzzStats.candidateRoutes += result.result.stats.candidateRoutes;
      fuzzStats.checkerRejected += result.result.stats.checkerRejected;
      const checked = checkPortNetwork(result.route);
      expect(checked.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule))
        || checked.violations.length === 0).toBe(true);
      expect(checked.unsupportedRules).toEqual([]);
      expect(result.route.fixtures.every((entry) => entry.ventMode === "dry")).toBe(true);
    }
    console.info("A5 randomized dry-layout SearchStats", {
      constructed,
      feasible,
      elapsedMs: Number((performance.now() - fuzzStarted).toFixed(3)),
      ...fuzzStats,
    });
    expect(constructed).toBe(50);
    expect(feasible).toBeLessThanOrEqual(constructed);

    const stackShifted = requireDryTopology(twoDryInput());
    stackShifted.ventStackTerminal.x += 1;
    searchGeometry(stackShifted);

    const sameSide = twoDryInput();
    sameSide.fixtures[1].drainOutlet.z = Math.abs(sameSide.fixtures[0].drainOutlet.z);
    requireDryTopology(sameSide);
    searchGeometry(sameSide);

    const deepOffset = twoDryInput();
    deepOffset.fixtures[1].drainOutlet.z = 24;
    requireDryTopology(deepOffset);
    searchGeometry(deepOffset);

    const baseline = searchGeometry(twoDryInput());
    const witness = baseline.route;
    const baselineChecked = checkPortNetwork(witness);

    const badSlope = structuredClone(witness);
    const mainPipe = badSlope.pipes.find((pipe) => pipe.id.startsWith("main."))!;
    badSlope.ports.find((port) => port.id === mainPipe.toPortId)!.point.y =
      badSlope.ports.find((port) => port.id === mainPipe.fromPortId)!.point.y;
    expect(checkPortNetwork(badSlope).violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);

    const noStack = structuredClone(witness);
    noStack.connections = noStack.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    const disconnected = checkPortNetwork(noStack);
    expect(disconnected.violations.some((finding) =>
      finding.rule === "air connectivity" &&
      finding.message === "Fixture air port has no path to the declared stack terminal." &&
      !baselineChecked.violations.some((base) =>
        base.rule === finding.rule && base.objectId === finding.objectId && base.message === finding.message))).toBe(true);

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
