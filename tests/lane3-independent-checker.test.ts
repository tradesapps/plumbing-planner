import { describe, expect, it } from "vitest";
import { checkCandidate, type CandidateRoute, type CheckJob } from "../src/lane3/independent-checker";

const job: CheckJob = {
  terminals: { drain: "main", vent: "stack" },
  fixtures: [{ id: "lav", drainNode: "lav.drain", ventNode: "lav.vent" }],
  outsideDiameterIn: { "2": 2.375, "3": 3.5, "4": 4.5 },
  rules: { minimumPipeClearanceIn: 0.25 },
};

const route: CandidateRoute = {
  nodes: [
    { id: "lav.drain", point: { x: 0, y: 10, z: 0 } },
    { id: "main", point: { x: 48, y: 9, z: 0 } },
    { id: "lav.vent", point: { x: 0, y: 40, z: 0 } },
    { id: "stack", point: { x: 48, y: 40, z: 0 } },
  ],
  segments: [
    { id: "drain", from: "lav.drain", to: "main", size: 2, services: ["drain"], drainFlow: ["lav.drain", "main"] },
    { id: "vent", from: "lav.vent", to: "stack", size: 2, services: ["vent"] },
  ],
};

describe("lane3 independent candidate checker", () => {
  it("screens a connected route at exactly quarter-inch-per-foot grade", () => {
    const report = checkCandidate(job, route);
    expect(report.status).toBe("screened");
    expect(report.violations).toEqual([]);
    expect(report.unverified).toContain("UPC trap-arm lengths and complete vent sizing/arrangement requirements");
  });

  it("rejects a drain segment below the configured minimum grade", () => {
    const changed = structuredClone(route);
    changed.nodes.find((node) => node.id === "main")!.point.y = 9.25;
    const report = checkCandidate(job, changed);
    expect(report.status).toBe("rejected");
    expect(report.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);
  });

  it("keeps the 1/4-inch grade on 3-inch pipe even when the larger-pipe exception is selected", () => {
    const changed = structuredClone(route);
    changed.nodes.find((node) => node.id === "main")!.point.y = 9.5;
    changed.segments[0].size = 3;
    const report = checkCandidate({ ...job, impracticalFourInchSlopeException: true, approvedFourInchSlopeException: true }, changed);
    expect(report.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);
  });

  it("uses the 1% grade only for an explicitly impractical and approved 4-inch run", () => {
    const changed = structuredClone(route);
    changed.nodes.find((node) => node.id === "main")!.point.y = 9.5;
    changed.segments[0].size = 4;
    const report = checkCandidate({ ...job, impracticalFourInchSlopeException: true, approvedFourInchSlopeException: true }, changed);
    expect(report.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(false);
    const withoutApproval = checkCandidate({ ...job, impracticalFourInchSlopeException: true }, changed);
    expect(withoutApproval.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);
  });

  it("rejects a fixture with no independent path to the vent terminal", () => {
    const changed = structuredClone(route);
    changed.segments = changed.segments.filter((segment) => segment.id !== "vent");
    const report = checkCandidate(job, changed);
    expect(report.violations.some((finding) => finding.rule === "vent connectivity")).toBe(true);
  });

  it("rejects orphan drainage segments and downstream splits across the whole network", () => {
    const orphan = structuredClone(route);
    orphan.nodes.push(
      { id: "orphan.up", point: { x: 0, y: 20, z: 0 } },
      { id: "orphan.down", point: { x: 12, y: 19.75, z: 0 } },
    );
    orphan.segments.push({
      id: "orphan-drain",
      from: "orphan.up",
      to: "orphan.down",
      size: 2,
      services: ["drain"],
      drainFlow: ["orphan.up", "orphan.down"],
    });
    const orphanReport = checkCandidate(job, orphan);
    expect(orphanReport.violations.some((finding) => finding.rule === "drain connectivity")).toBe(true);

    const split = structuredClone(route);
    split.segments.push({
      id: "second-downstream-path",
      from: "lav.drain",
      to: "main",
      size: 2,
      services: ["drain"],
      drainFlow: ["lav.drain", "main"],
    });
    const splitReport = checkCandidate(job, split);
    expect(splitReport.violations.some((finding) => finding.rule === "drain network tree")).toBe(true);
  });

  it("rejects vent loops and orphan vent segments", () => {
    const loop = structuredClone(route);
    loop.segments.push({ id: "parallel-vent", from: "lav.vent", to: "stack", size: 2, services: ["vent"] });
    const loopReport = checkCandidate(job, loop);
    expect(loopReport.violations.some((finding) => finding.rule === "vent network tree")).toBe(true);

    const orphan = structuredClone(route);
    orphan.nodes.push(
      { id: "orphan.vent.a", point: { x: 0, y: 60, z: 0 } },
      { id: "orphan.vent.b", point: { x: 12, y: 60, z: 0 } },
    );
    orphan.segments.push({ id: "orphan-vent", from: "orphan.vent.a", to: "orphan.vent.b", size: 2, services: ["vent"] });
    const orphanReport = checkCandidate(job, orphan);
    expect(orphanReport.violations.some((finding) => finding.rule === "vent connectivity")).toBe(true);
  });

  it("checks segment clearance against explicit framing solids", () => {
    const collisionJob: CheckJob = {
      ...job,
      framingObstacles: [{ id: "blocking", min: { x: 20, y: 8.5, z: -1 }, max: { x: 22, y: 10.5, z: 1 } }],
    };
    const collisionReport = checkCandidate(collisionJob, route);
    expect(collisionReport.violations.some((finding) => finding.rule === "framing collision")).toBe(true);

    const clearanceJob: CheckJob = {
      ...job,
      rules: { ...job.rules, minimumFramingClearanceIn: 0.5 },
      framingObstacles: [{ id: "blocking-low", min: { x: 20, y: 7, z: -1 }, max: { x: 22, y: 8, z: 1 } }],
    };
    const clearanceReport = checkCandidate(clearanceJob, route);
    expect(clearanceReport.violations.some((finding) => finding.rule === "framing collision")).toBe(false);
    expect(clearanceReport.warnings.some((finding) => finding.rule === "framing clearance")).toBe(true);
  });

  it("allows a solid crossing only when the declared bore fits the pipe and its straight crossing", () => {
    const joistJob: CheckJob = {
      ...job,
      structuralMembers: [{ id: "j1", kind: "joist", depthIn: 9.25, bearing: false }],
      framingObstacles: [{ id: "j1", min: { x: 0, y: 0, z: 0 }, max: { x: 1.5, y: 9.25, z: 48 }, penetrationAxis: "x" }],
      openings: [{
        id: "opening-1", memberId: "j1", diameterIn: 3, centerDepthIn: 4.625, alongIn: 24,
        axis: "x", center: { x: 0.75, y: 4.625, z: 24 }, status: "existing",
      }],
    };
    const throughBore: CandidateRoute = {
      ...structuredClone(route),
      nodes: route.nodes.map((node) => {
        if (node.id === "lav.drain") return { ...node, point: { x: -1, y: 4.75, z: 24 } };
        if (node.id === "main") return { ...node, point: { x: 2, y: 4.6875, z: 24 } };
        return node;
      }),
      penetrations: [{ id: "use-existing-hole", openingId: "opening-1", segmentId: "drain" }],
    };
    const allowed = checkCandidate(joistJob, throughBore);
    expect(allowed.status).toBe("screened");
    expect(allowed.violations).toEqual([]);

    const misalignedJob = structuredClone(joistJob);
    misalignedJob.openings![0].center.y += 0.5;
    const rejected = checkCandidate(misalignedJob, throughBore);
    expect(rejected.violations.some((finding) => finding.rule === "framing collision")).toBe(true);

    const proposedJob = structuredClone(joistJob);
    proposedJob.openings![0].status = "proposed";
    const strict = checkCandidate(proposedJob, throughBore);
    expect(strict.violations.some((finding) => finding.rule === "proposed opening not allowed")).toBe(true);
    proposedJob.rules.allowProposedOpenings = true;
    const optedIn = checkCandidate(proposedJob, throughBore);
    expect(optedIn.status).toBe("screened");
    expect(optedIn.warnings.some((finding) => finding.rule === "proposed framing opening")).toBe(true);
  });

  it("recomputes clearances from outside diameters and 3D centerlines", () => {
    const changed = structuredClone(route);
    changed.nodes.find((node) => node.id === "lav.vent")!.point = { x: 0, y: 10, z: 2 };
    changed.nodes.find((node) => node.id === "stack")!.point = { x: 48, y: 9, z: 2 };
    changed.segments[1].services = ["drain"];
    changed.segments[1].drainFlow = ["lav.vent", "stack"];
    changed.segments[1].id = "second-drain";
    const report = checkCandidate(job, changed);
    expect(report.violations.some((finding) => finding.rule === "pipe collision")).toBe(true);
  });

  it("requires joist-hole edges to stay at least 2 inches from the top and bottom", () => {
    const structuralJob: CheckJob = {
      ...job,
      structuralMembers: [{ id: "j1", kind: "joist", depthIn: 9.25, bearing: false }],
      openings: [{
        id: "edge-hole", memberId: "j1", diameterIn: 2, centerDepthIn: 3, alongIn: 24,
        axis: "x", center: { x: 0.75, y: 3, z: 24 }, status: "existing",
      }],
    };
    const changed: CandidateRoute = {
      ...route,
      penetrations: [{ id: "use-edge-hole", openingId: "edge-hole", segmentId: "drain" }],
    };

    expect(checkCandidate(structuralJob, changed).violations.some((finding) => finding.rule === "joist hole edge distance")).toBe(false);
    structuralJob.openings![0].centerDepthIn = 2.999;
    structuralJob.openings![0].center.y = 2.999;
    expect(checkCandidate(structuralJob, changed).violations.some((finding) => finding.rule === "joist hole edge distance")).toBe(true);
  });

  it("checks joist opening diameter, edge clearance, and hole separation from raw dimensions", () => {
    const structuralJob: CheckJob = {
      ...job,
      structuralMembers: [{ id: "j1", kind: "joist", depthIn: 9.25, bearing: false }],
      openings: [
        { id: "h1", memberId: "j1", diameterIn: 3.25, centerDepthIn: 2.2, alongIn: 12, axis: "x", center: { x: 0.75, y: 2.2, z: 12 }, status: "existing" },
        { id: "h2", memberId: "j1", diameterIn: 2.5, centerDepthIn: 2.2, alongIn: 16, axis: "x", center: { x: 0.75, y: 2.2, z: 16 }, status: "existing" },
      ],
    };
    const changed: CandidateRoute = {
      ...route,
      penetrations: [
        { id: "use-h1", openingId: "h1", segmentId: "drain" },
        { id: "use-h2", openingId: "h2", segmentId: "drain" },
      ],
    };
    const report = checkCandidate(structuralJob, changed);
    expect(report.violations.some((finding) => finding.rule === "joist hole diameter")).toBe(true);
    expect(report.violations.some((finding) => finding.rule === "joist hole edge distance")).toBe(true);
    expect(report.violations.some((finding) => finding.rule === "joist hole separation")).toBe(true);
  });
});
