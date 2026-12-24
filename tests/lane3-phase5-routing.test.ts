import { describe, expect, it } from "vitest";
import { weightSets } from "../src/cost";
import { defaultConstraints } from "../src/job";
import { branchNeedsJoistEscape, planCollinearHoleBranch, planJoistBayEscape } from "../src/lane3/joist-escape";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { estimatePortNetworkCost, searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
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
    // The stack penetration and distant floor opening are not fixture-drop
    // bores. Tier 0 proves the missing bore; later Tier 1 candidate stages are
    // explicitly exploratory because this synthetic range is not exhaustive.
    exploreAfterUnresolved: true,
    site,
  };
}

const NEW_CHECKER_RULES = new Set([
  "fitting space", "horizontal dry vent slope", "trap arm fall", "trap arm length", "trap arm slope",
  "drain DFU size", "wall face breakout", "move-hole new penetration",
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

function expectTightenedCheckerRejection(
  result: ReturnType<typeof searchPortNetworks>,
  candidates: Array<{ checked: ReturnType<typeof checkPortNetwork> }>,
) {
  expect(result.status).not.toBe("feasible");
  expect(candidates.length).toBeGreaterThan(0);
  expect(candidates.some(({ checked }) =>
    checked.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule)))).toBe(true);
}

describe("lane3 phase 5 routing", () => {
  it("keeps wall drops in joist bays when unrelated plate and floor openings exist", () => {
    const { result, candidates } = collectCandidates(bayInput());
    expectTightenedCheckerRejection(result, candidates);
    expect(result.tierSearchStats?.[0].status).toBe("infeasible");
    expect(result.tierSearchStats?.[0].blockingReasons?.[0]).toContain("bottom-plate opening");
    expect(result.tierSearchStats?.some((entry) => entry.exploratory)).toBe(true);
    const route = candidates.find(({ network }) => network.pipes.some((pipe) => pipe.id === "drop.lav"))!.network;
    const ports = new Map(route.ports.map((port) => [port.id, port]));
    const drop = route.pipes.find((pipe) => pipe.id === "drop.lav")!;
    const at = ports.get(drop.fromPortId)!.point;
    expect(at.z).toBeGreaterThan(9.5);
    expect(at.z).toBeLessThan(22.5);
    expect(Math.abs(at.z - 50)).toBeGreaterThan(8);
    expect(route.modifications?.some((modification) => modification.kind === "joist-bore")).toBe(false);
  });

  it("staggers two wall drops in one joist bay onto strictly increasing stations", () => {
    const input = bayInput();
    input.fixtures = [
      fixture("lav", "lavatory", 1.75, 24, 14, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true }),
      fixture("lav2", "lavatory", 1.75, 24, 18, { outlet: "wall", sizeIn: 1.5, dryVentAllowed: true, wetVentAllowed: false }),
    ];
    input.site!.fixtureOutlets = { lav: "wall", lav2: "wall" };
    const { result, candidates } = collectCandidates(input);
    expectTightenedCheckerRejection(result, candidates);
    const route = candidates.find(({ network }) => network.fixtures.length === 2
      && network.pipes.some((pipe) => pipe.id === "drop.lav")
      && network.pipes.some((pipe) => pipe.id === "drop.lav2"))!.network;
    const ports = new Map(route.ports.map((port) => [port.id, port]));
    const station = (id: string) => ports.get(`wye.${id}.run-out`)!.point.x;
    const order = route.fixtures.map((fixture) => fixture.id);
    expect(order).toHaveLength(2);
    expect(station(order[1])).toBeGreaterThan(station(order[0]));
    const drops = order.map((id) => ports.get(route.pipes.find((pipe) => pipe.id === `drop.${id}`)!.fromPortId)!.point.z);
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
    const { result, candidates } = collectCandidates(input);
    expectTightenedCheckerRejection(result, candidates);
    const chosen = candidates.find(({ network }) =>
      network.pipes.find((pipe) => pipe.id === "drop.wc")?.penetrations
        ?.some((use) => use.openingId === "floor-outlet-wc"));
    expect(chosen).toBeDefined();
    const route = chosen!.network;
    const drop = route.pipes.find((pipe) => pipe.id === "drop.wc")!;
    expect(drop.penetrations).toEqual(expect.arrayContaining([
      expect.objectContaining({ openingId: "floor-outlet-wc" }),
    ]));
    const ports = new Map(route.ports.map((port) => [port.id, port]));
    const arm = route.pipes.find((pipe) => pipe.id.startsWith("arm.wc"))!;
    expect(Math.abs(ports.get(arm.fromPortId)!.point.z - ports.get(arm.toPortId)!.point.z)).toBeGreaterThan(0);
    expect(chosen!.checked.violations.some((finding) => NEW_CHECKER_RULES.has(finding.rule))).toBe(true);
    expect(chosen!.checked.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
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
    const baseline = collectCandidates(input);
    expectTightenedCheckerRejection(baseline.result, baseline.candidates);
    const baselineRoute = baseline.candidates.find(({ network }) =>
      network.pipes.some((entry) => entry.id === "main.upstream"))!.network;
    const pipe = baselineRoute.pipes.find((entry) => entry.id === "main.upstream")!;
    const ports = new Map(baselineRoute.ports.map((port) => [port.id, port]));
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
    const threadedSearch = collectCandidates({ ...input, site: {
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
    expectTightenedCheckerRejection(threadedSearch.result, threadedSearch.candidates);
    const threaded = threadedSearch.candidates.find(({ network }) => {
      const used = new Set(network.pipes.flatMap((entry) => (entry.penetrations ?? []).map((use) => use.openingId)));
      return holes.every((hole) => used.has(hole.id));
    });
    expect(threaded).toBeDefined();
    expect(threaded!.network.modifications?.some((modification) => modification.kind === "joist-bore") ?? false).toBe(false);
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
    const { result, candidates } = collectCandidates(input);
    expectTightenedCheckerRejection(result, candidates);
    const chosen = candidates.find(({ network }) =>
      network.fixtures.find((entry) => entry.id === "wc")?.ventMode === "wet"
      && network.fixtures.find((entry) => entry.id === "lav")?.ventMode === "dry");
    expect(chosen).toBeDefined();
    expect(chosen!.checked.unsupportedRules).toEqual([]);
    expect(chosen!.checked.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
  });

  it("keeps a wall drain at the fixture size and reports a positive cost that changes with the weights", () => {
    const input = bayInput();
    input.fixtures[0].sizeIn = 2;
    const base = collectCandidates(input);
    expectTightenedCheckerRejection(base.result, base.candidates);
    const baseRoute = base.candidates.find(({ network }) => network.pipes.some((pipe) => pipe.id.includes("lav")))!.network;
    const drains = baseRoute.pipes.filter((pipe) => pipe.id.includes("lav") &&
      (pipe.service === "drain" || pipe.service === "wet-vent"));
    expect(drains.length).toBeGreaterThan(0);
    expect(drains.every((pipe) => pipe.sizeIn >= 2)).toBe(true);
    const baseCost = estimatePortNetworkCost(baseRoute);
    expect(baseCost).toBeGreaterThan(0);
    const wide = collectCandidates({ ...input, costWeights: weightSets()[4].weights });
    expectTightenedCheckerRejection(wide.result, wide.candidates);
    const wideRoute = wide.candidates.find(({ network }) => network.pipes.some((pipe) => pipe.id.includes("lav")))!.network;
    const wideCost = estimatePortNetworkCost(wideRoute, weightSets()[4].weights);
    expect(wideCost).toBeGreaterThan(0);
    expect(wideCost).not.toBe(baseCost);
  });

  it("reuses a collinear joist hole when the minimum-grade line fits and refuses a path past the joists", () => {
    const constraints = defaultConstraints();
    const site: Lane3Site = {
      members: [
        member("joist", "joist", { x: 15.25, y: -12, z: -1 }, { x: 16.75, y: 0, z: 40 }, 12),
        member("joist-far", "joist", { x: 40, y: -12, z: -1 }, { x: 41.5, y: 0, z: 40 }, 12),
        member("subfloor", "subfloor", { x: 0, y: -0.75, z: 0 }, { x: 48, y: 0, z: 36 }, 0.75),
      ],
      openings: [{ id: "hole", memberId: "joist", memberKind: "joist", memberIndex: 1,
        center: { x: 16, y: -7.334, z: 0 }, diameterIn: 2.5, axis: "x", status: "existing" }],
      fixtureOutlets: {}, washerBoxes: [], constraints, pipeClearanceIn: 0, holeClearanceIn: 0,
    };
    const threaded = planCollinearHoleBranch(site, { x: 24, y: -5, z: 0 }, { x: 0, y: -5, z: 0 }, { x: 0, y: -8, z: 0 }, 2);
    expect(threaded?.openings).toEqual([{ openingId: "hole", diameterIn: 2.5, reused: true }]);
    expect(threaded?.waypoints.every((point) => point.z <= 36)).toBe(true);
    const drop = { x: 24, y: -5, z: 10 };
    const trunk = { x: 0, y: -5, z: 10 };
    const terminal = { x: 0, y: -8, z: 80 };
    expect(branchNeedsJoistEscape(site, drop, trunk, 2)).toBe(true);
    expect(planJoistBayEscape(site, drop, trunk, terminal, 2, 0, 0.25)).toBeUndefined();
  });
});
