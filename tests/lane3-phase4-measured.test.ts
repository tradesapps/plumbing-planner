import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { weightSets } from "../src/cost";
import { defaultConstraints } from "../src/job";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { existingHoleChainGradeWitness, joistOpeningCapacity, planCollinearHoleBranch, planJoistBayEscape } from "../src/lane3/joist-escape";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { assignWallDrops, materializeHoleChainCandidate, planHoleChainParallelMainRoute, searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { RangeBox } from "../src/lane3/bounded-search";
import type { PortPoint } from "../src/lane3/port-network-checker";

function toWorld(point: PortPoint, frame: NonNullable<PortNetworkSearchInput["frame"]>): PortPoint {
  const side = { x: frame.axis.z, z: -frame.axis.x };
  return { x: frame.origin.x + frame.axis.x * point.x + side.x * point.z, y: point.y,
    z: frame.origin.z + frame.axis.z * point.x + side.z * point.z };
}

function toLocal(point: PortPoint, frame: NonNullable<PortNetworkSearchInput["frame"]>): PortPoint {
  const dx = point.x - frame.origin.x;
  const dz = point.z - frame.origin.z;
  return { x: dx * frame.axis.x + dz * frame.axis.z, y: point.y,
    z: dx * frame.axis.z - dz * frame.axis.x };
}

describe("lane3 Phase 5 measured bathroom", () => {
  it("keeps wall-outlet washer drops in the trunk bay when a priced sistered stud run is permitted", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000, maxBoxes: 1, coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") return;
    const drops = assignWallDrops(adapted.input);
    const washer = adapted.input.fixtures.find((fixture) => fixture.id === "fixture-3")!;
    const outletWorld = washer.outletPosition!;
    const drop = drops.get(washer.id);
    expect(drop).toBeDefined();
    expect(Math.abs(drop! - outletWorld.x)).toBeGreaterThan(1);
    // The washer's x=24-inch outlet must be routed through the wall to the
    // main's joist bay; the resulting stud bores are priced as Tier 1 sisters.
    expect(drop).toBeGreaterThanOrEqual(44);
    expect(drop).toBeLessThanOrEqual(58);
  });

  it("retains the exact one-third-depth capacity and allows contained off-center hole threading", () => {
    const members = [16, 32, 48].map((x, index) => ({ id: `joist-${index + 1}`, kind: "joist" as const,
      label: `2x10 ${index + 1}`, box: { min: { x: x - 0.25, y: -8.75, z: 0 },
        max: { x: x + 0.25, y: 0.5, z: 216 } }, engineered: false, bearing: false, depthIn: 9.25, thicknessIn: 0.5 }));
    const openings = members.map((member, index) => ({ id: `hole-${index + 1}`, memberId: member.id,
      memberKind: "joist" as const, memberIndex: index + 1,
      center: { x: (member.box.min.x + member.box.max.x) / 2,
        y: [-4.125 + (9.25 / 3 - (2.5 + 2.375) / 2), -4.458, -4.792][index], z: 30 },
      diameterIn: 2.5, axis: "x" as const, status: "existing" as const }));
    const site = { members, openings, fixtureOutlets: {}, washerBoxes: [], constraints: defaultConstraints(),
      pipeClearanceIn: 0, holeClearanceIn: 0 };
    expect(joistOpeningCapacity(members[0], openings[0], 2.375)).toBeCloseTo(9.25 / 3, 12);
    const plan = planCollinearHoleBranch(site, { x: 0, y: -3, z: 30 }, { x: 64, y: -5, z: 30 },
      { x: 64, y: -8.6666666667, z: 216 }, 2);
    expect(plan).toBeDefined();
    expect(plan?.openings).toHaveLength(3);
    expect(plan?.openings.some((opening) => !opening.reused && opening.diameterIn > 3 &&
      Math.abs(opening.diameterIn - 9.25 / 3) < 1e-6)).toBe(true);
    expect(plan?.openings.every((opening) => opening.diameterIn <= 9.25 / 3 + 1e-6)).toBe(true);
  });

  it("proves the measured shower cannot reach the fixed main through hole-2, hole-3, and hole-4 at legal size", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000, maxBoxes: 1, coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    expect(adapted.input.mainDrainStart).toBeDefined();
    if (!adapted.input.mainDrainStart) throw new Error("existing main start was not adapted");
    const frame = adapted.input.frame!;
    const mainStart = toWorld(adapted.input.mainDrainStart, frame);
    const terminal = toWorld(adapted.input.mainDrainTerminal.point, frame);
    const witness = existingHoleChainGradeWitness(adapted.site, ["hole-2", "hole-3", "hole-4"],
      mainStart, terminal, 2);
    expect(witness).toBeDefined();
    expect(witness?.shortfallIn).toBeGreaterThan(0.069);
    expect(witness?.minimumNecessaryQuarterInDiameterIn).toBe(3.25);
    expect(witness?.legalMaximumDiameterIn).toBeCloseTo(9.25 / 3, 12);
    expect(witness?.requiredFirstCenterlineY).toBeCloseTo(-4.5343, 3);
    expect(witness?.maximumFirstCenterlineY).toBeCloseTo(-4.6042, 3);

    const hole4 = adapted.site.openings.find((opening) => opening.id === "hole-4")!;
    const centerlinePathToTerminal = 32 + Math.hypot(terminal.x - hole4.center.x, terminal.z - hole4.center.z);
    const exactCenterlineRequirement = terminal.y + centerlinePathToTerminal / 48;
    expect(exactCenterlineRequirement).toBeCloseTo(-4.4569, 3);
    expect(exactCenterlineRequirement - witness!.maximumFirstCenterlineY).toBeCloseTo(0.1472, 3);

    const hole2 = adapted.site.openings.find((opening) => opening.id === "hole-2")!;
    const hole3 = adapted.site.openings.find((opening) => opening.id === "hole-3")!;
    const hole4World = hole4.center;
    const wyeZ = hole4World.z + Math.abs(hole4World.x - terminal.x);
    const wyeY = mainStart.y - (wyeZ - mainStart.z) / 48;
    const finalWyeRun = Math.hypot(terminal.x - hole4World.x, wyeZ - hole4World.z);
    const runFromHole2 = 16 + 16 + finalWyeRun;
    const centerlines = [wyeY + runFromHole2 / 48,
      wyeY + (16 + finalWyeRun) / 48, wyeY + finalWyeRun / 48];
    const openings = [hole2, hole3, hole4];
    const yellowDiameters = centerlines.map((centerY, index) => Math.ceil((centerY - openings[index].center.y +
      (openings[index].diameterIn + 2.375) / 2 - 1e-7) * 4) / 4);
    expect(yellowDiameters).toEqual([3.5, 3, 2.75]);
    expect(yellowDiameters[0]).toBeGreaterThan(witness!.legalMaximumDiameterIn);
  });

  it("builds a shower hole-chain, in-bay continuation, and angled join to the fixed main", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000, maxBoxes: 1, coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const fixture = adapted.input.fixtures.find((candidate) => candidate.id === "fixture-4")!;
    const frame = adapted.input.frame!;
    const stationWorld = { x: 54, y: -6 - (80 - 72) / 48, z: 80 };
    const route = planHoleChainParallelMainRoute(adapted.input, fixture, fixture.drainOutlet,
      toLocal(stationWorld, frame));
    expect(route).toBeDefined();
    if (!route) throw new Error("No existing-hole route was constructed for the shower.");
    const points = route.map((point) => toWorld(point, frame));
    expect(points.at(-1)).toEqual(stationWorld);
    expect(points).toHaveLength(4); // start, turn into bay, turn towards wye, junction
    for (let index = 1; index < points.length; index++) {
      const horizontal = Math.hypot(points[index].x - points[index - 1].x,
        points[index].z - points[index - 1].z);
      expect(points[index - 1].y - points[index].y + 1e-8).toBeGreaterThanOrEqual(horizontal / 48);
    }
    for (const id of ["hole-2", "hole-3", "hole-4"]) {
      const hole = adapted.site.openings.find((opening) => opening.id === id)!;
      const member = adapted.site.members.find((candidate) => candidate.id === hole.memberId)!;
      const planeX = (member.box.min.x + member.box.max.x) / 2;
      const crossing = points.slice(1).flatMap((to, index) => {
        const from = points[index];
        if (Math.min(from.x, to.x) > planeX || Math.max(from.x, to.x) < planeX || Math.abs(to.x - from.x) < 1e-8) return [];
        const t = (planeX - from.x) / (to.x - from.x);
        return [{ x: planeX, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t }];
      })[0];
      expect(crossing, `${id} crossing is materialized`).toBeDefined();
      expect(crossing?.z).toBeCloseTo(30, 5);
      expect(crossing!.y - 2.375 / 2).toBeGreaterThanOrEqual(member.box.min.y + 2 - 1e-6);
      expect(crossing!.y + 2.375 / 2).toBeLessThanOrEqual(member.box.max.y - 2 + 1e-6);
    }
    const previous = points.at(-2)!;
    const branchAxis = { x: previous.x - stationWorld.x, y: previous.y - stationWorld.y,
      z: previous.z - stationWorld.z };
    const mainAxis = { x: 0, y: -1 / Math.sqrt(48 ** 2 + 1), z: 48 / Math.sqrt(48 ** 2 + 1) };
    const angle = Math.acos(Math.max(-1, Math.min(1,
      -(branchAxis.x * mainAxis.x + branchAxis.y * mainAxis.y + branchAxis.z * mainAxis.z) /
      Math.hypot(branchAxis.x, branchAxis.y, branchAxis.z)))) * 180 / Math.PI;
    expect(angle).toBeGreaterThan(40);
    expect(angle).toBeLessThan(50);
  });

  it.each(["dry", "wet"] as const)("checks the full four-branch network with a %s shower", (mode) => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const { input, site } = adapted;
    const junctionOrder = ["fixture-2", "fixture-1", "fixture-4", "fixture-3"];
    const drops = assignWallDrops(input);
    const box: RangeBox = {};
    const fixed = (value: number) => ({ min: value, max: value });
    junctionOrder.forEach((id, i) => {
      const x = 8 + 12 * i;
      box[`station.${id}.x`] = fixed(x);
      box[`station.${id}.y`] = fixed(-6 - x / 48);
      box[`station.${id}.z`] = fixed(0);
      if (drops.has(id)) box[`wallDrop.${id}.along`] = fixed(drops.get(id)!);
    });
    const route = materializeHoleChainCandidate(input, { id: "fixed", junctionOrder,
      ventModes: { "fixture-1": "dry", "fixture-2": "dry", "fixture-3": "dry", "fixture-4": mode } }, box);
    if (!route) throw new Error("Lost a branch before verification");
    expect(route.fixtures).toHaveLength(4);
    if (mode === "dry") expect(route.fixtures.find((f) => f.id === "fixture-4")?.airPortId).toBe("takeoff.fixture-4.vent");
    const report = checkPortNetwork(route, site);
    expect(report.violations.filter((v) => ["wye branch angle", "elbow port axes", "port orientation",
      "air connectivity", "vent takeoff axis", "fixture air port", "drain connectivity"].includes(v.rule))).toEqual([]);
    const wcBends = route.fittings.filter((f) => f.id.startsWith("branch-elbow.arm.fixture-2."));
    expect(wcBends).toHaveLength(2);
    const bends = wcBends.map((bend) => route.ports.find((p) => p.id === bend.ports[0].portId)!.point);
    expect(bends[0].x).toBeCloseTo(bends[1].x);
    expect(bends[0].x).not.toBeCloseTo(54);
    expect(bends[0].z).toBeLessThan(bends[1].z);
    expect(Math.abs(bends[1].x - 54)).toBeCloseTo(80 - bends[1].z);
  });

  it("checks saved search candidate 1835 directly without moving the main", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxTopologies: 1, maxBoxes: 1, coarseStepIn: 12 });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const saved = JSON.parse(readFileSync("findings/phase6/hand-built-route.json", "utf8")) as { network: Parameters<typeof checkPortNetwork>[0] };
    expect(saved.network.pipes.length).toBeGreaterThan(0);
    const network = saved.network;
    const mainStart = network.ports.find((port) => port.id === "main.source")?.point;
    const mainEnd = network.ports.find((port) => port.id === "main.terminal")?.point;
    expect(mainStart).toEqual({ x: 54, y: -6, z: 72 });
    expect(mainEnd).toEqual({ x: 54, y: -9, z: 216 });
    expect(network.pipes.filter((pipe) => pipe.id.startsWith("arm.fixture-4.")).length).toBeGreaterThanOrEqual(8);
    expect(network.modifications?.filter((item) => item.kind === "move-hole").map((item) => item.replacesOpeningId))
      .toEqual(expect.arrayContaining(["hole-2", "hole-3", "hole-4"]));
    const checked = checkPortNetwork(network, adapted.site);
    expect(checked.status).toBe("rejected");
    expect(checked.violations.map((finding) => finding.rule)).toEqual(expect.arrayContaining([
      "wye branch angle", "pipe clearance", "fitting clearance", "elbow port axes",
    ]));
    expect(checked.unsupportedRules).toEqual([]);
  });

  it("surfaces the measured straight-through hole-chain bound without claiming global infeasibility", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000, maxBoxes: 1, coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const result = searchPortNetworks(adapted.input);
    expect(result.inputVariantsEvaluated).toBe(3);
    const shiftLabels = [...new Set(result.tierSearchStats?.map((entry) => entry.inputVariant)
      .filter((label): label is string => !!label && label.startsWith("fixture-1 outlet shift ")) ?? [])];
    expect(shiftLabels).toHaveLength(2);
    expect(shiftLabels.every((label) => !label.endsWith("+0.000 in") && !label.endsWith("-0.000 in"))).toBe(true);
    const blocker = result.blockers?.find((item) => item.findingKind.includes("Straight-through existing-hole-chain grade obstruction") &&
      item.affectedObjects.some((object) => object.includes("hole-2 -> hole-3 -> hole-4")));
    expect(blocker?.fixtureIds).toEqual(["fixture-4"]);
    expect(blocker?.inputVariants).toEqual(expect.arrayContaining([
      "fixed outlets", expect.stringContaining("fixture-1 outlet shift"),
    ]));
    expect(blocker?.findingKind).toContain("short by at least 0.070 in");
    expect(blocker?.resolutionOptions?.[0]).toContain("at least 3.25 in at hole-2");
    expect(blocker?.resolutionOptions?.[0]).toContain("not a sufficient route proof");
    expect(blocker?.resolutionOptions?.[1]).toContain("below-joist soffit route");
    expect(blocker?.resolutionOptions?.[1]).toContain("not established by this search");
    expect(result.status).not.toBe("infeasible");
  });

  it("reports the measured bathroom honestly across all five weight sets", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000,
      maxBoxes: 100000,
      coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const frame = adapted.input.frame;
    if (!frame) throw new Error("measured bathroom has no project frame");
    const site = adapted.site;
    const subfloor = site.members.find((member) => member.kind === "subfloor");
    expect(subfloor).toBeDefined();
    const terminal = toWorld(adapted.input.mainDrainTerminal.point, frame);
    const shower = adapted.input.fixtures.find((fixture) => fixture.id === "fixture-4");
    const washer = adapted.input.fixtures.find((fixture) => fixture.id === "fixture-3");
    expect(shower && washer).toBeTruthy();
    if (!shower || !washer || !subfloor) return;
    const showerWorld = toWorld({ ...shower.drainOutlet, y: -5.25 }, frame);
    const washerWorld = toWorld({ ...washer.drainOutlet, y: -5.25 }, frame);
    const trunk = toWorld({ x: adapted.input.mainDrainTerminal.point.x, y: -5.25, z: 0 }, frame);
    expect(planCollinearHoleBranch(site, showerWorld, trunk, terminal, shower.sizeIn ?? 2)).toBeUndefined();
    expect(planCollinearHoleBranch(site, washerWorld, trunk, terminal, washer.sizeIn ?? 2)).toBeUndefined();
    expect(planJoistBayEscape(site, showerWorld, trunk, terminal, shower.sizeIn ?? 2, 0,
      site.pipeClearanceIn ?? 0)).toBeUndefined();
    expect(planJoistBayEscape(site, washerWorld, trunk, terminal, washer.sizeIn ?? 2, 1,
      site.pipeClearanceIn ?? 0)).toBeUndefined();

    const results = weightSets().map(({ name, weights }) => {
      const defaultResult = searchPortNetworks({ ...adapted.input, costWeights: weights, maxBoxes: 100000 });
      if (defaultResult.status === "feasible") {
        const checked = checkPortNetwork(defaultResult.route, site);
        expect(checked.violations).toEqual([]);
        expect(checked.unsupportedRules).toEqual([]);
        expect(defaultResult.estimatedCost).toBeGreaterThan(0);
      } else if (defaultResult.status === "budget_exhausted") {
        expect(defaultResult.unresolvedBoxes).toBeGreaterThan(0);
      }
      const fixedStats = defaultResult.tierSearchStats?.filter((entry) => entry.inputVariant === "fixed outlets") ?? [];
      expect(fixedStats[0].status, `${name}: fixed-outlet Tier 0 wall-drop proof`).toBe("infeasible");
      expect(fixedStats.some((entry) => entry.stage === "bundled-tier1-coarse"),
        `${name}: bundled route gets an early coarse check`).toBe(true);
      const yellowIndex = fixedStats.findIndex((entry) => entry.stage === "yellow-bump-out-coarse");
      if (yellowIndex >= 0) {
        expect(fixedStats.findIndex((entry) => entry.stage === "bundled-tier1-coarse"),
          `${name}: yellow follows the strict coarse probe`).toBeLessThan(yellowIndex);
      }
      expect(fixedStats[0].blockingReasons?.[0], `${name}: Tier 0 witness`)
        .toContain("bottom-plate opening");
      expect(defaultResult.topologyEnumerationStatus, `${name}: all topologies retained`).toBe("complete");
      expect(defaultResult.enumeratedTopologies, `${name}: constructed topologies`).toBeGreaterThanOrEqual(192);
      expect(defaultResult.stats.boxesExamined, `${name}: search actually explored candidate domains`).toBeGreaterThan(0);
      expect(defaultResult.stats.candidateRoutes, `${name}: measured search materializes concrete candidates`).toBeGreaterThan(0);
      expect(defaultResult.checkerRejectionSummary?.candidatesChecked, `${name}: checker candidate accounting`)
        .toBeGreaterThan(0);
      expect(defaultResult.checkerRejectionSummary?.candidatesRejected, `${name}: rejected candidate accounting`)
        .toBeLessThanOrEqual(defaultResult.checkerRejectionSummary?.candidatesChecked ?? 0);
      expect(defaultResult.checkerRejectionSummary?.byRule.length, `${name}: per-rule candidate counts`).toBeGreaterThan(0);
      expect(defaultResult.checkerRejectionSummary?.candidatesChecked, `${name}: counted candidates match stage totals`)
        .toBe(defaultResult.tierSearchStats?.reduce((sum, entry) => sum + entry.stats.candidateRoutes, 0));
      expect(defaultResult.status, `${name}: no incomplete search is labelled infeasible`).not.toBe("infeasible");
      const vanityStudBlocker = defaultResult.blockers?.find((blocker) => blocker.memberId === "stud-5" &&
        blocker.fixtureIds.includes("fixture-1") && blocker.affectedObjects.some((object) => object.includes("wall-run")));
      expect(vanityStudBlocker?.resolutionOptions, `${name}: vanity/stud blocker options`).toEqual(expect.arrayContaining([
        expect.stringContaining("fixtureFlex"), expect.stringContaining("sister"),
        expect.stringContaining("two cripples"), expect.stringContaining("wall bump-out"),
      ]));

      const result = searchPortNetworks({ ...adapted.input, costWeights: weights, maxBoxes: 1,
        exploreAfterUnresolved: true });
      expect(result.status, name).toBe("budget_exhausted");
      expect(result.topologyEnumerationStatus, name).toBe("complete");
      expect(result.enumeratedTopologies, name).toBeGreaterThan(0);
      expect(result.exploratory, name).toBe(true);
      expect(result.searchTier, name).toBe(2);
      expect(result.tierSearchStats?.some((entry) => entry.tier === 1 && entry.exploratory), name).toBe(true);
      expect(result.tierSearchStats?.some((entry) => entry.tier === 2 && entry.exploratory), name).toBe(true);
      expect(result.tierSearchStats?.find((entry) => entry.tier === 1 && entry.stage === "single-change")?.exploratory,
        name).toBeUndefined();
      expect(result.tierSearchStats?.filter((entry) => entry.stage === "two-change" ||
        entry.stage === "bundled-tier1" || entry.tier === 2).every((entry) => entry.exploratory === true), name).toBe(true);
      expect(result.tierSearchStats?.filter((entry) => entry.status === "infeasible")
        .every((entry) => entry.tier === 0), name).toBe(true);
      if (result.status !== "budget_exhausted") return result;
      expect(result.unresolvedBoxes, name).toBeGreaterThan(0);
      const reasons = result.tierSearchStats?.flatMap((entry) => entry.blockingReasons ?? []) ?? [];
      expect(reasons.length, name).toBeGreaterThan(0);
      expect("estimatedCost" in result).toBe(false);
      return result;
    });
    expect(results).toHaveLength(5);
    expect(new Set(results.map((result) => result.enumeratedTopologies)).size).toBe(1);
  });

  it("keeps a checker-accepted measured route inside the framed floor and on the existing holes", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000, maxBoxes: 100000, coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    if (!adapted.input.frame) throw new Error("measured bathroom has no project frame");
    const result = searchPortNetworks(adapted.input);
    expect(result.status, JSON.stringify({ status: result.status, tier: result.searchTier,
      stats: result.stats, checkerRejectionSummary: result.checkerRejectionSummary,
      tierSearchStats: result.tierSearchStats, blockers: result.blockers })).toBe("feasible");
    if (result.status !== "feasible") throw new Error(`No checker-accepted measured route: ${result.status}`);
    const frame = adapted.input.frame;
    const subfloor = adapted.site.members.find((member) => member.kind === "subfloor")!;
    const checked = checkPortNetwork(result.route, adapted.site);
    expect(checked.violations).toEqual([]);
    expect(checked.unsupportedRules).toEqual([]);
    expect(checked.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
    expect(checked.status === "screened" || (checked.status === "needs_review" && result.yellowAlternative)).toBe(true);
    expect(result.estimatedCost).toBeGreaterThan(0);
    expect(result.route.modifications?.some((modification) => modification.kind === "joist-bore")).toBe(false);
    expect(result.route.fixtures.map((fixture) => fixture.id).sort())
      .toEqual(adapted.input.fixtures.map((fixture) => fixture.id).sort());
    const used = new Set(result.route.pipes.flatMap((pipe) => (pipe.penetrations ?? [])
      .filter((use) => adapted.site.members.some((member) => member.kind === "joist" && member.id === use.memberId))
      .map((use) => use.openingId)));
    expect([...used].every((id) => adapted.site.openings.some((opening) => opening.id === id && opening.status === "existing") ||
      result.route.proposedOpenings?.some((opening) => opening.id === id && result.route.modifications?.some((modification) =>
        (modification.kind === "move-hole" || modification.kind === "enlarge-hole" ||
          (modification.kind === "bracketed-enlarge-hole" && modification.yellowLabel === "metal-bracket")) &&
        modification.openingId === id && adapted.site.openings.some((old) => old.status === "existing" &&
          old.id === modification.replacesOpeningId && old.memberId === opening.memberId))))).toBe(true);
    const mainStart = toWorld(adapted.input.mainDrainStart!, frame);
    const mainEnd = toWorld(adapted.input.mainDrainTerminal.point, frame);
    const mainSource = result.route.ports.find((port) => port.id === "main.source");
    const mainTerminal = result.route.ports.find((port) => port.id === "main.terminal");
    expect(mainSource?.point).toEqual(mainStart);
    expect(mainTerminal?.point).toEqual(mainEnd);
    const mainAxis = { x: mainEnd.x - mainStart.x, y: mainEnd.y - mainStart.y, z: mainEnd.z - mainStart.z };
    const mainLengthSquared = mainAxis.x ** 2 + mainAxis.y ** 2 + mainAxis.z ** 2;
    for (const pipe of result.route.pipes.filter((item) => item.id.startsWith("main."))) {
      for (const portId of [pipe.fromPortId, pipe.toPortId]) {
        const point = result.route.ports.find((port) => port.id === portId)!.point;
        const t = ((point.x - mainStart.x) * mainAxis.x + (point.y - mainStart.y) * mainAxis.y +
          (point.z - mainStart.z) * mainAxis.z) / mainLengthSquared;
        expect(t).toBeGreaterThanOrEqual(-1e-6);
        expect(t).toBeLessThanOrEqual(1 + 1e-6);
        const projected = { x: mainStart.x + mainAxis.x * t, y: mainStart.y + mainAxis.y * t,
          z: mainStart.z + mainAxis.z * t };
        expect(Math.hypot(point.x - projected.x, point.y - projected.y, point.z - projected.z)).toBeLessThan(0.01);
      }
    }
    for (const port of result.route.ports) {
      const world = port.point; // materialized networks already use world coordinates
      const onMainExit = result.route.pipes.some((pipe) => pipe.id.startsWith("main.") &&
        (pipe.fromPortId === port.id || pipe.toPortId === port.id) &&
        world.z > subfloor.box.max.z + 1e-6);
      const coveredByYellow = result.route.modifications?.some((modification) => modification.kind === "bump-out" &&
        modification.from && modification.to &&
        world.x >= modification.from.x - 1e-6 && world.x <= modification.to.x + 1e-6 &&
        world.y >= modification.from.y - 1e-6 && world.y <= modification.to.y + 1e-6 &&
        world.z >= modification.from.z - 1e-6 && world.z <= modification.to.z + 1e-6);
      if (!onMainExit && !coveredByYellow) {
        expect(world.z).toBeGreaterThanOrEqual(subfloor.box.min.z - 1e-6);
        expect(world.z).toBeLessThanOrEqual(subfloor.box.max.z + 1e-6);
      }
    }
    const lav = result.route.pipes.find((pipe) => pipe.id.includes("fixture-1") &&
      (pipe.service === "drain" || pipe.service === "wet-vent"));
    expect(lav?.sizeIn).toBeGreaterThanOrEqual(2);
  });
});
