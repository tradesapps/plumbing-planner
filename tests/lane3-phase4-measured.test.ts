import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { describe, expect, it } from "vitest";
import { weightSets } from "../src/cost";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { planCollinearHoleBranch, planJoistBayEscape } from "../src/lane3/joist-escape";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { PortPoint } from "../src/lane3/port-network-checker";

function toWorld(point: PortPoint, frame: NonNullable<PortNetworkSearchInput["frame"]>): PortPoint {
  const side = { x: frame.axis.z, z: -frame.axis.x };
  return { x: frame.origin.x + frame.axis.x * point.x + side.x * point.z, y: point.y,
    z: frame.origin.z + frame.axis.z * point.x + side.z * point.z };
}

describe("lane3 Phase 5 measured bathroom", () => {
  it("refuses an out-of-floor escape and does not call the unsolved framed floor infeasible", () => {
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
      const started = performance.now();
      const result = searchPortNetworks({ ...adapted.input, costWeights: weights });
      const elapsedMs = performance.now() - started;
      console.info("Phase 5 measured bathroom", JSON.stringify({
        weightSet: name,
        elapsedMs: Number(elapsedMs.toFixed(1)),
        status: result.status,
        searchTier: result.searchTier,
        enumeratedTopologies: result.enumeratedTopologies,
        topologyEnumerationStatus: result.topologyEnumerationStatus,
        tierSearchStats: result.tierSearchStats?.map(({ tier, stage, status, openingCount, stats }) =>
          ({ tier, stage, status, openingCount, stats })),
      }));
      expect(elapsedMs, name).toBeLessThan(5000);
      expect(result.status, name).toBe("unresolved");
      expect(result.topologyEnumerationStatus, name).toBe("incomplete");
      expect(result.enumeratedTopologies, name).toBeGreaterThan(0);
      expect(result.exploratory, name).toBe(false);
      expect(result.searchTier, name).toBe(0);
      expect(result.tierSearchStats?.map((entry) => entry.tier), name).toEqual([0]);
      expect(result.tierSearchStats?.some((entry) => entry.stage === "single-change" || entry.stage === "two-change" ||
        entry.stage === "bundled-tier1" || entry.stage === "joist-bore"), name).toBe(false);
      expect(result.tierSearchStats?.every((entry) => entry.status !== "infeasible"), name).toBe(true);
      if (result.status !== "unresolved") return result;
      expect(result.checkerReasons.some((reason) => reason.includes("not an exhaustive proof") ||
        reason.includes("not constructed")), name).toBe(true);
      const reasons = result.tierSearchStats?.flatMap((entry) => entry.blockingReasons ?? []) ?? [];
      expect(reasons.some((reason) => reason.includes("fixture-1")), name).toBe(true);
      expect(reasons.some((reason) => reason.includes("joist")), name).toBe(true);
      if (result.status === "unresolved") {
        expect("estimatedCost" in result).toBe(false);
      }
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
      expect(result.status).toBe("unresolved");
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
