import { beforeAll, describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { auditFittingSpace } from "../src/lane3/fitting-space";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks } from "../src/lane3/port-network-search";

describe("catalog spacing on a shared bathroom drain", () => {
  const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxBoxes: 8 });
  if (adapted.status !== "ready") throw new Error("Missing measured site");
  const { input, site } = adapted;
  let network: PortNetwork;
  beforeAll(() => {
    const result = searchPortNetworks(input);
    if (result.status !== "feasible") throw new Error(result.status);
    expect(result.yellowAlternative).toBe(true);
    expect(result.construction?.status).toBe("needs_review");
    network = result.route;
  }, 120000);

  it("uses an in-wall lavatory vent and brings the washer in downstream of the wet section", () => {
    const checked = checkPortNetwork(network, site);
    expect(checked.status).toBe("needs_review");
    expect(checked.violations).toEqual([]);
    expect(checked.unsupportedRules).toEqual([]);
    expect([...new Set(checked.needsReview.map(f => f.rule))]).toEqual(["wet-vent eligibility"]);
    expect(network.fixtures.filter(f => f.ventMode === "wet").map(f => f.kind).sort())
      .toEqual(["shower", "water-closet"]);
    expect(network.modifications?.some(m => m.kind === "joist-bore")).toBe(false);
    expect(network.modifications?.filter(m => m.kind === "move-hole")).toHaveLength(3);
    const point = (id: string) => network.ports.find(p => p.id === id)!.point;
    expect(point("wye.fixture-3.run-in").z).toBeGreaterThan(point("wye.fixture-2.run-out").z);
    expect(point("fixture-1.outlet").x).toBeGreaterThan(64.75);
    for (const p of network.pipes.filter(p => p.id.startsWith("dry-rise."))) {
      expect(point(p.fromPortId).z).toBeCloseTo(1.75);
      expect(point(p.toPortId).z).toBeCloseTo(1.75);
    }
  });

  it("reserves both hub faces and adds the socket depths to the cut only", () => {
    const audit = auditFittingSpace(network, site);
    expect(audit.blockers).toEqual([]);
    expect(audit.pieces).toHaveLength(network.pipes.length);
    expect(audit.pieces.every(p => p.gapIn !== null && p.gapIn >= 0)).toBe(true);
    expect(audit.turns.every(t => t.part)).toBe(true);
    const main = audit.pieces.find(p => p.pipeId === "main.upstream")!;
    expect(main.toFaceIn).toBe(6.625);
    const branch = audit.pieces.find(p => p.pipeId === "shared.fixture-4.2")!;
    expect(branch.gapIn).toBeCloseTo(branch.lengthIn - 1.5 - 4.65625);
    expect(branch.cutIn).toBeCloseTo(branch.gapIn! + 2 * 0.84375);
  });

  it("flags a short main lead even when a pipe can be cut to a positive length", () => {
    const copy = structuredClone(network);
    const lead = copy.pipes.find(p => p.id === "main.upstream")!;
    copy.ports.find(p => p.id === lead.fromPortId)!.point.z += 1;
    const audit = auditFittingSpace(copy, site);
    expect(audit.status).toBe("blocked");
    expect(audit.blockers).toContain("main.upstream has overlapping hubs");
    expect(audit.pieces.find(p => p.pipeId === lead.id)?.cutIn).toBeNull();
  });

  it("flags an off-wall dry rise and a vent elbow without a catalog angle", () => {
    const copy = structuredClone(network);
    const bottom = copy.ports.find(p => p.id === "dry-rise.fixture-1.from")!;
    bottom.point = { ...bottom.point, y: -2, z: 24 };
    const bend = copy.ports.find(p => p.id === "air-stack-offset.out")!;
    bend.axis = { x: 0, y: Math.sqrt(3) / 2, z: -0.5 };
    const audit = auditFittingSpace(copy, site);
    expect(audit.blockers).toContain("air-stack-offset has no matching catalog bend");
    expect(audit.blockers).toContainEqual(expect.stringMatching(/dry-rise.fixture-1 rises outside/));
  });
});
