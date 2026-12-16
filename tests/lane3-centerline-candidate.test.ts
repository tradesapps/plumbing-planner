import { describe, expect, it } from "vitest";
import { searchBoundedRanges, type SearchTopology } from "../src/lane3/bounded-search";
import { buildCenterlineTreeCandidate, type PointDomain } from "../src/lane3/centerline-candidate";
import { checkCandidate, type CheckJob } from "../src/lane3/independent-checker";
import { proveCenterlineCollisionForWholeBox } from "../src/lane3/range-pruning";
import { enumerateConnectionTopologies, type ConnectionTopology } from "../src/lane3/topologies";

interface OpenBasementData {
  networks: { topology: ConnectionTopology; service: "drain" | "vent"; size: number }[];
  nodeDomains: Record<string, PointDomain>;
}

const job: CheckJob = {
  terminals: { drain: "main", vent: "stack" },
  fixtures: [
    { id: "lav", drainNode: "lav.drain", ventNode: "lav.vent" },
    { id: "washer", drainNode: "washer.drain", ventNode: "washer.vent" },
  ],
  outsideDiameterIn: { "1.5": 1.9, "2": 2.375, "3": 3.5 },
  rules: { minimumPipeClearanceIn: 0.25 },
};

function openBasementTopology(): SearchTopology[] {
  const drainTree = enumerateConnectionTopologies(["lav.drain", "washer.drain"], "main", 10).topologies[0];
  const ventTree = enumerateConnectionTopologies(["lav.vent", "washer.vent"], "stack", 10).topologies[0];
  const nodeDomains: Record<string, PointDomain> = {
    "lav.drain": { x: 0, y: 10, z: 0 },
    "washer.drain": { x: 12, y: 10, z: 0 },
    main: { x: 24, y: { min: 9, max: 9.5 }, z: 0 },
    "lav.vent": { x: 0, y: 40, z: 10 },
    "washer.vent": { x: 12, y: 40, z: -10 },
    stack: { x: 24, y: 40, z: 0 },
  };
  const data: OpenBasementData = {
    networks: [
      { topology: drainTree, service: "drain", size: 3 },
      { topology: ventTree, service: "vent", size: 1.5 },
    ],
    nodeDomains,
  };
  return [{
    id: "two-fixture-open-basement",
    dimensions: [{ id: "main.y", phase: "backbone", ranges: [nodeDomains.main.y as { min: number; max: number }] }],
    mainSlopeConstraints: [
      { id: "lav-to-main", horizontalRunIn: 24, downstreamElevationDimensionId: "main.y", upstreamElevationIn: 10, minimumSlopeInPerIn: 0.25 / 12 },
      { id: "washer-to-main", horizontalRunIn: 12, downstreamElevationDimensionId: "main.y", upstreamElevationIn: 10, minimumSlopeInPerIn: 0.25 / 12 },
    ],
    data,
  }];
}

function sharedDrainAndVentTrees(): { networks: OpenBasementData["networks"]; nodeDomains: Record<string, PointDomain> } {
  const drain: ConnectionTopology = {
    id: "bathroom-drain",
    sourceIds: ["lav.drain"],
    sinkId: "main",
    junctionIds: ["wet-upstream", "wet-downstream"],
    edges: [["lav.drain", "wet-upstream"], ["wet-upstream", "wet-downstream"], ["wet-downstream", "main"]],
  };
  const vent: ConnectionTopology = {
    id: "bathroom-vent",
    sourceIds: ["lav.vent"],
    sinkId: "stack",
    junctionIds: ["wet-upstream", "wet-downstream"],
    edges: [["lav.vent", "wet-upstream"], ["wet-upstream", "wet-downstream"], ["wet-downstream", "stack"]],
  };
  return {
    networks: [
      { topology: drain, service: "drain", size: 2 },
      { topology: vent, service: "vent", size: 2 },
    ],
    nodeDomains: {
      "lav.drain": { x: 0, y: 10, z: 0 },
      "lav.vent": { x: 0, y: 30, z: 10 },
      "wet-upstream": { x: 8, y: 9.75, z: 0 },
      "wet-downstream": { x: { min: 15.75, max: 16.25 }, y: 9.5, z: 0 },
      main: { x: 24, y: 9.25, z: 0 },
      stack: { x: 24, y: 30, z: 10 },
    },
  };
}

const sharedSegmentJob: CheckJob = {
  terminals: { drain: "main", vent: "stack" },
  fixtures: [{ id: "lav", drainNode: "lav.drain", ventNode: "lav.vent" }],
  outsideDiameterIn: { "2": 2.375 },
  rules: { minimumPipeClearanceIn: 0.25 },
};

describe("lane3 explicit tree centerline candidates", () => {
  it("builds a main-first tree candidate and screens it independently", () => {
    const result = searchBoundedRanges(openBasementTopology(), {
      coarseStepIn: 12,
      finalStepIn: 0.25,
      maxBoxes: 100,
    }, {
      proveImpossible: () => undefined,
      materialize: (box, topology) => {
        const data = topology.data as OpenBasementData;
        return buildCenterlineTreeCandidate(data.networks, data.nodeDomains, box);
      },
      verify: (route) => {
        const check = checkCandidate(job, route);
        return { accepted: check.status === "screened", reasons: check.violations.map((finding) => `${finding.rule}:${finding.objectId}:${finding.measured}`) };
      },
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      expect(result.stats.coarseBoxes).toBe(1);
      const report = checkCandidate(job, result.route);
      expect(report.violations).toEqual([]);
      expect(report.unverified).toContain("fitting type, orientation, catalog body, and center-to-end dimensions");
    }
  });

  it("merges coincident drain and vent edges into one shared physical candidate segment", () => {
    const { networks, nodeDomains } = sharedDrainAndVentTrees();
    const candidate = buildCenterlineTreeCandidate(networks, nodeDomains, {
      "wet-downstream.x": { min: 16, max: 16 },
    });
    expect(candidate).not.toBeNull();
    const shared = candidate!.segments.find((segment) =>
      new Set([segment.from, segment.to]).has("wet-upstream") &&
      new Set([segment.from, segment.to]).has("wet-downstream"));
    expect(shared?.services).toEqual(["drain", "vent"]);
    expect(candidate!.segments).toHaveLength(5);
    const report = checkCandidate(sharedSegmentJob, candidate!);
    expect(report.status).toBe("screened");
    expect(report.violations).toEqual([]);
    expect(report.unverified).toContain("UPC wet-vent eligibility, including clothes-washer discharge, pending the adopted Washington clause");
  });

  it("refuses to merge service edges with different sizes or conflicting drain directions", () => {
    const differentSize = sharedDrainAndVentTrees();
    differentSize.networks[1].size = 1.5;
    expect(buildCenterlineTreeCandidate(differentSize.networks, differentSize.nodeDomains, {
      "wet-downstream.x": { min: 16, max: 16 },
    })).toBeNull();

    const opposingDrain = sharedDrainAndVentTrees();
    opposingDrain.networks[1].service = "drain";
    opposingDrain.networks[1].topology.edges[1] = ["wet-downstream", "wet-upstream"];
    expect(buildCenterlineTreeCandidate(opposingDrain.networks, opposingDrain.nodeDomains, {
      "wet-downstream.x": { min: 16, max: 16 },
    })).toBeNull();
  });

  it("searches a shared-segment candidate with the independent checker as oracle", () => {
    const { networks, nodeDomains } = sharedDrainAndVentTrees();
    const result = searchBoundedRanges([{
      id: "shared-bathroom-segment",
      dimensions: [{ id: "wet-downstream.x", phase: "backbone", ranges: [{ min: 15.75, max: 16.25 }] }],
      data: { networks, nodeDomains } satisfies OpenBasementData,
    }], { coarseStepIn: 0.5, finalStepIn: 0.25, maxBoxes: 20 }, {
      proveImpossible: () => undefined,
      materialize: (box, topology) => {
        const data = topology.data as OpenBasementData;
        return buildCenterlineTreeCandidate(data.networks, data.nodeDomains, box);
      },
      verify: (candidate) => {
        const report = checkCandidate(sharedSegmentJob, candidate);
        return { accepted: report.status === "screened", reasons: report.violations.map((finding) => `${finding.rule}:${finding.objectId ?? ""}`) };
      },
    });
    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      const report = checkCandidate(sharedSegmentJob, result.route);
      expect(report.violations).toEqual([]);
      expect(result.route.segments.filter((segment) => segment.services.length === 2)).toHaveLength(1);
    }
  });

  it("keeps exhaustive no-route and point-budget outcomes distinct for shared candidates", () => {
    const { networks, nodeDomains } = sharedDrainAndVentTrees();
    const blockedJob: CheckJob = {
      ...sharedSegmentJob,
      framingObstacles: [{ id: "blocking", min: { x: 3, y: 9, z: -1 }, max: { x: 5, y: 11, z: 1 } }],
    };
    const run = (maxBoxes: number) => searchBoundedRanges([{
      id: "blocked-shared-bathroom-segment",
      dimensions: [{ id: "wet-downstream.x", phase: "backbone", ranges: [{ min: 15.75, max: 16.25 }] }],
      data: { networks, nodeDomains } satisfies OpenBasementData,
    }], { coarseStepIn: 0.5, finalStepIn: 0.25, maxBoxes }, {
      proveImpossible: () => undefined,
      materialize: (box, topology) => {
        const data = topology.data as OpenBasementData;
        return buildCenterlineTreeCandidate(data.networks, data.nodeDomains, box);
      },
      verify: (candidate) => {
        const report = checkCandidate(blockedJob, candidate);
        return { accepted: report.status === "screened", reasons: report.violations.map((finding) => finding.rule) };
      },
    });

    const exhaustive = run(20);
    expect(exhaustive.status).toBe("infeasible");
    if (exhaustive.status === "infeasible") expect(exhaustive.resolutionIn).toBe(0.25);

    const cutoff = run(2);
    expect(cutoff.status).toBe("budget_exhausted");
    if (cutoff.status === "budget_exhausted") expect(cutoff.unresolvedBoxes).toBeGreaterThan(0);
  });

  it("leaves a candidate unresolved when a range coordinate is missing from the box", () => {
    const topology = openBasementTopology()[0];
    topology.dimensions = [];
    const data = topology.data as OpenBasementData;
    const result = buildCenterlineTreeCandidate(data.networks, data.nodeDomains, {});
    expect(result).toBeNull();
  });

  it("places generated internal junctions from declared point ranges", () => {
    const tree = enumerateConnectionTopologies(["a", "b", "c"], "main", 10).topologies[0];
    const nodes: Record<string, PointDomain> = {
      a: { x: 0, y: 10, z: 0 },
      b: { x: 12, y: 10, z: 0 },
      c: { x: 24, y: 10, z: 0 },
      main: { x: 36, y: 8.5, z: 0 },
      [tree.junctionIds[0]]: { x: { min: 11.75, max: 12.25 }, y: { min: 8.75, max: 9.25 }, z: 0 },
    };
    const candidate = buildCenterlineTreeCandidate(
      [{ topology: tree, service: "drain", size: 3 }],
      nodes,
      {
        [`${tree.junctionIds[0]}.x`]: { min: 11.75, max: 12.25 },
        [`${tree.junctionIds[0]}.y`]: { min: 8.75, max: 9.25 },
      },
    );

    expect(candidate).not.toBeNull();
    expect(candidate?.nodes.map((node) => node.id)).toContain(tree.junctionIds[0]);
    expect(candidate?.segments).toHaveLength(4);
  });

  it("keeps a forbidden coordinate gap between disjoint legal ranges", () => {
    const topology = openBasementTopology()[0];
    const data = topology.data as OpenBasementData;
    data.nodeDomains.main.z = [{ min: 0, max: 1 }, { min: 3, max: 4 }];
    const candidate = buildCenterlineTreeCandidate(data.networks, data.nodeDomains, {
      "main.y": { min: 9.25, max: 9.25 },
      "main.z": { min: 1.5, max: 2.5 },
    });
    expect(candidate).toBeNull();
  });

  it("refines main-lane range to clear a framing solid", () => {
    const topology = openBasementTopology()[0];
    const data = topology.data as OpenBasementData;
    data.nodeDomains.main.z = { min: 0, max: 12 };
    topology.dimensions.push({ id: "main.z", phase: "backbone", ranges: [{ min: 0, max: 12 }] });
    const framingJob: CheckJob = {
      ...job,
      framingObstacles: [{ id: "blocking", min: { x: 18, y: 8.5, z: -2 }, max: { x: 22, y: 10.5, z: 2 } }],
    };
    const highCandidate = buildCenterlineTreeCandidate(data.networks, data.nodeDomains, {
      "main.y": { min: 9, max: 9.25 },
      "main.z": { min: 11.75, max: 12 },
    });
    expect(highCandidate).not.toBeNull();
    expect(checkCandidate(framingJob, highCandidate!).violations).toEqual([]);

    const result = searchBoundedRanges([topology], {
      coarseStepIn: 12,
      finalStepIn: 0.25,
      maxBoxes: 1000,
    }, {
      proveImpossible: (box, candidateTopology) => {
        const candidateData = candidateTopology.data as OpenBasementData;
        return proveCenterlineCollisionForWholeBox({
          networks: candidateData.networks,
          nodeDomains: candidateData.nodeDomains,
          box,
          framingSolids: framingJob.framingObstacles ?? [],
          outsideDiameterIn: framingJob.outsideDiameterIn,
        });
      },
      materialize: (box, candidateTopology) => {
        const candidateData = candidateTopology.data as OpenBasementData;
        return buildCenterlineTreeCandidate(candidateData.networks, candidateData.nodeDomains, box);
      },
      verify: (route) => {
        const check = checkCandidate(framingJob, route);
        return { accepted: check.status === "screened", reasons: check.violations.map((finding) => `${finding.rule}:${finding.objectId}:${finding.measured}`) };
      },
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      expect(result.stats.checkerRejected).toBeGreaterThan(0);
      expect(result.stats.refinedBoxes).toBeGreaterThan(0);
      expect(result.route.nodes.find((node) => node.id === "main")!.point.z).toBeGreaterThan(8);
      expect(checkCandidate(framingJob, result.route).violations).toEqual([]);
    }
  });

  it("proves a fixed colliding backbone infeasible across the final range", () => {
    const topology = openBasementTopology()[0];
    const framingJob: CheckJob = {
      ...job,
      framingObstacles: [{ id: "blocking", min: { x: 18, y: 8.5, z: -2 }, max: { x: 22, y: 10.5, z: 2 } }],
    };
    const result = searchBoundedRanges([topology], {
      coarseStepIn: 12,
      finalStepIn: 0.25,
      maxBoxes: 100,
    }, {
      proveImpossible: (box, candidateTopology) => {
        const candidateData = candidateTopology.data as OpenBasementData;
        return proveCenterlineCollisionForWholeBox({
          networks: candidateData.networks,
          nodeDomains: candidateData.nodeDomains,
          box,
          framingSolids: framingJob.framingObstacles ?? [],
          outsideDiameterIn: framingJob.outsideDiameterIn,
        });
      },
      materialize: (box, candidateTopology) => {
        const candidateData = candidateTopology.data as OpenBasementData;
        return buildCenterlineTreeCandidate(candidateData.networks, candidateData.nodeDomains, box);
      },
      verify: (route) => {
        const check = checkCandidate(framingJob, route);
        return { accepted: check.status === "screened", reasons: check.violations.map((finding) => finding.rule) };
      },
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") {
      expect(result.blockingReasons.some((reason) => reason.includes("colliding with framing solid blocking"))).toBe(true);
    }
  });

  it("does not prune a wide lane range or a segment that may use an opening", () => {
    const tree = { id: "single-drain", sinkId: "main", sourceIds: ["fixture"], junctionIds: [], edges: [["fixture", "main"]] } as ConnectionTopology;
    const networks = [{ topology: tree, service: "drain" as const, size: 3 }];
    const nodeDomains: Record<string, PointDomain> = {
      fixture: { x: 0, y: 10, z: 0 },
      main: { x: 24, y: { min: 9, max: 9.5 }, z: { min: 0, max: 12 } },
    };
    const box = {
      "main.y": { min: 9, max: 9.5 },
      "main.z": { min: 0, max: 12 },
    };
    const framingSolids = [{ id: "blocking", min: { x: 10, y: 8.5, z: -2 }, max: { x: 14, y: 10.5, z: 2 } }];
    const baseInput = {
      networks,
      nodeDomains,
      box,
      framingSolids,
      outsideDiameterIn: job.outsideDiameterIn,
    };

    expect(proveCenterlineCollisionForWholeBox(baseInput)).toBeUndefined();
    const possiblePair = "drain-single-drain-1/blocking";
    expect(proveCenterlineCollisionForWholeBox({
      ...baseInput,
      nodeDomains: { ...nodeDomains, main: { x: 24, y: { min: 9, max: 9.5 }, z: 0 } },
      box: { "main.y": { min: 9, max: 9.5 }, "main.z": { min: 0, max: 0 } },
      possibleOpeningPairs: new Set([possiblePair]),
    })).toBeUndefined();
  });
});
