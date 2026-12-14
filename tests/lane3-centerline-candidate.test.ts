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
    data,
  }];
}

function proveMainSlopeImpossible(box: Record<string, { min: number; max: number }>, topology: SearchTopology): string | undefined {
  const data = topology.data as OpenBasementData;
  for (const network of data.networks.filter((item) => item.service === "drain")) {
    for (const [from, to] of network.topology.edges) {
      if (to !== network.topology.sinkId) continue;
      const upstream = data.nodeDomains[from];
      const downstream = data.nodeDomains[to];
      if (typeof upstream.y !== "number" || typeof downstream.x !== "number" || typeof upstream.x !== "number" ||
          typeof downstream.z !== "number" || typeof upstream.z !== "number") continue;
      const horizontal = Math.hypot(downstream.x - upstream.x, downstream.z - upstream.z);
      const greatestFall = upstream.y - box["main.y"].min;
      if (greatestFall + 1e-8 < horizontal * (0.25 / 12)) return "UPC 708.1 grade to main";
    }
  }
  return undefined;
}

describe("lane3 explicit tree centerline candidates", () => {
  it("builds a main-first tree candidate and screens it independently", () => {
    const result = searchBoundedRanges(openBasementTopology(), {
      coarseStepIn: 12,
      finalStepIn: 0.25,
      maxBoxes: 100,
    }, {
      proveImpossible: proveMainSlopeImpossible,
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
        return proveMainSlopeImpossible(box, candidateTopology) ?? proveCenterlineCollisionForWholeBox({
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
        return proveMainSlopeImpossible(box, candidateTopology) ?? proveCenterlineCollisionForWholeBox({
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
