import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { describe, expect, it } from "vitest";
import { weightSets } from "../src/cost";
import { defaultConstraints } from "../src/job";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { joistOpeningCapacity, planCollinearHoleBranch, planJoistBayEscape } from "../src/lane3/joist-escape";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { assignWallDrops, searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { PortPoint } from "../src/lane3/port-network-checker";

function toWorld(point: PortPoint, frame: NonNullable<PortNetworkSearchInput["frame"]>): PortPoint {
  const side = { x: frame.axis.z, z: -frame.axis.x };
  return { x: frame.origin.x + frame.axis.x * point.x + side.x * point.z, y: point.y,
    z: frame.origin.z + frame.axis.z * point.x + side.z * point.z };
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
      const defaultResult = searchPortNetworks({ ...adapted.input, costWeights: weights });
      expect(defaultResult.status, `${name}: default mode`).toBe("budget_exhausted");
      expect(defaultResult.searchTier, `${name}: default mode`).toBe(1);
      expect(defaultResult.exploratory, `${name}: default mode`).toBe(false);
      expect(defaultResult.tierSearchStats?.map((entry) => [entry.tier, entry.status]), `${name}: default mode`)
        .toEqual([[0, "infeasible"], [1, "budget_exhausted"], [1, "budget_exhausted"]]);
      expect(defaultResult.tierSearchStats?.[1].stage, `${name}: bundled route gets an early coarse check`)
        .toBe("bundled-tier1-coarse");
      expect(defaultResult.tierSearchStats?.[0].blockingReasons?.[0], `${name}: Tier 0 witness`)
        .toContain("bottom-plate opening");
      expect(defaultResult.topologyEnumerationStatus, `${name}: all topologies retained`).toBe("complete");
      expect(defaultResult.enumeratedTopologies, `${name}: constructed topologies`).toBeGreaterThanOrEqual(192);
      expect(defaultResult.stats.candidateRoutes, `${name}: Tier 1 candidate routes`).toBeGreaterThan(0);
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
    if (adapted.status !== "ready" || !adapted.input.frame) return;
    const result = searchPortNetworks(adapted.input);
    if (result.status !== "feasible") {
      expect(result.status).toBe("budget_exhausted");
      return;
    }
    const frame = adapted.input.frame;
    const subfloor = adapted.site.members.find((member) => member.kind === "subfloor")!;
    const checked = checkPortNetwork(result.route, adapted.site);
    expect(checked.violations).toEqual([]);
    expect(checked.unsupportedRules).toEqual([]);
    expect(checked.needsReview.filter((finding) => finding.rule === "wet-vent air path")).toEqual([]);
    expect(result.estimatedCost).toBeGreaterThan(0);
    expect(result.route.modifications?.some((modification) => modification.kind === "joist-bore")).toBe(false);
    const used = new Set(result.route.pipes.flatMap((pipe) => (pipe.penetrations ?? []).map((use) => use.openingId)));
    for (const hole of ["hole-1", "hole-2", "hole-3", "hole-4"]) expect(used.has(hole)).toBe(true);
    for (const port of result.route.ports) {
      const world = toWorld(port.point, frame);
      const onMainExit = result.route.pipes.some((pipe) => pipe.id.startsWith("main.") &&
        (pipe.fromPortId === port.id || pipe.toPortId === port.id) &&
        world.z > subfloor.box.max.z + 1e-6);
      if (!onMainExit) {
        expect(world.z).toBeGreaterThanOrEqual(subfloor.box.min.z - 1e-6);
        expect(world.z).toBeLessThanOrEqual(subfloor.box.max.z + 1e-6);
      }
    }
    const lav = result.route.pipes.find((pipe) => pipe.id.includes("fixture-1") &&
      (pipe.service === "drain" || pipe.service === "wet-vent"));
    expect(lav?.sizeIn).toBeGreaterThanOrEqual(2);
  });
});
