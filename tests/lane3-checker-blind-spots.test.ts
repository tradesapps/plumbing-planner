import { describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { loadBuiltinLane3Route } from "../src/lane3/builtin-routes";
import { UPC_TRAP_ARM } from "../src/rules";
import {
  checkPortNetwork,
  type NetworkFitting,
  type NetworkPipe,
  type NetworkPort,
  type PortNetwork,
} from "../src/lane3/port-network-checker";
import type { Lane3Opening, Lane3Site } from "../src/lane3/site";
import type { Member } from "../src/types";
import { fittingHubFaces, measurePipeMakeups, MIN_PHYSICAL_STUB_IN } from "../src/lane3/fitting-hub-faces";
import { minimumDrainSizeForLoad } from "../src/lane3/dwv-code";
import { inspectLane3Route } from "../src/lane3/route-inspect";
import type { LoadedLane3Route } from "../src/lane3/route-load";

function port(id: string, componentId: string, role: string, point: NetworkPort["point"], axis: NetworkPort["axis"]): NetworkPort {
  return { id, componentId, role, point, axis };
}

function alignPipeAxes(network: PortNetwork, pipeId: string): void {
  const pipe = network.pipes.find((item) => item.id === pipeId)!;
  const from = network.ports.find((item) => item.id === pipe.fromPortId)!;
  const to = network.ports.find((item) => item.id === pipe.toPortId)!;
  const vector = { x: to.point.x - from.point.x, y: to.point.y - from.point.y, z: to.point.z - from.point.z };
  const magnitude = Math.hypot(vector.x, vector.y, vector.z);
  from.axis = { x: -vector.x / magnitude, y: -vector.y / magnitude, z: -vector.z / magnitude };
  to.axis = { x: vector.x / magnitude, y: vector.y / magnitude, z: vector.z / magnitude };
  for (const endpoint of [from, to]) {
    const mate = network.connections.find((connection) => connection.aPortId === endpoint.id || connection.bPortId === endpoint.id);
    if (!mate) continue;
    const otherId = mate.aPortId === endpoint.id ? mate.bPortId : mate.aPortId;
    const other = network.ports.find((item) => item.id === otherId)!;
    other.axis = { x: -endpoint.axis.x, y: -endpoint.axis.y, z: -endpoint.axis.z };
  }
}

function dryVentNetwork(): PortNetwork {
  const start = { x: 12, y: 10.25, z: 0 };
  const rimPort = { x: 31.75, y: 30, z: 0 };
  const diagonal = { x: 1 / Math.sqrt(2), y: 1 / Math.sqrt(2), z: 0 };
  const pipes: NetworkPipe[] = [
    { id: "lav-drain", fromPortId: "lav-drain.from", toPortId: "lav-drain.tee", sizeIn: 2, service: "drain", drainFlow: ["lav-drain.from", "lav-drain.tee"] },
    { id: "main-drain", fromPortId: "main-drain.tee", toPortId: "main.end", sizeIn: 2, service: "drain", drainFlow: ["main-drain.tee", "main.end"] },
    { id: "dry-rise", fromPortId: "dry-rise.bottom", toPortId: "dry-rise.top", sizeIn: 1.5, service: "dry-vent" },
  ];
  const fitting: NetworkFitting = {
    id: "tee",
    type: "vent-takeoff",
    ports: [
      { portId: "tee.in", role: "drain-in" },
      { portId: "tee.out", role: "drain-out" },
      { portId: "tee.vent", role: "vent" },
    ],
  };
  return {
    ports: [
      port("lav.out", "lav", "drain", { x: 0, y: 10.5, z: 0 }, { x: 1, y: 0, z: 0 }),
      port("lav-drain.from", "lav-drain", "from", { x: 0, y: 10.5, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("lav-drain.tee", "lav-drain", "to", { x: 12, y: 10, z: 0 }, { x: 1, y: 0, z: 0 }),
      port("tee.in", "tee", "drain-in", { x: 12, y: 10, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("tee.out", "tee", "drain-out", { x: 12, y: 10, z: 0 }, { x: 1, y: 0, z: 0 }),
      port("main-drain.tee", "main-drain", "from", { x: 12, y: 10, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("main.end", "main-drain", "to", { x: 24, y: 9.75, z: 0 }, { x: 1, y: 0, z: 0 }),
      port("main.terminal", "main-terminal", "drain", { x: 24, y: 9.75, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("tee.vent", "tee", "vent", start, diagonal),
      port("dry-rise.bottom", "dry-rise", "from", start, { x: -diagonal.x, y: -diagonal.y, z: 0 }),
      port("dry-rise.top", "dry-rise", "to", rimPort, diagonal),
      port("stack.terminal", "stack-terminal", "air", rimPort, { x: -diagonal.x, y: -diagonal.y, z: 0 }),
    ],
    pipes,
    fittings: [fitting],
    connections: [
      { aPortId: "lav.out", bPortId: "lav-drain.from" },
      { aPortId: "lav-drain.tee", bPortId: "tee.in" },
      { aPortId: "tee.out", bPortId: "main-drain.tee" },
      { aPortId: "main.end", bPortId: "main.terminal" },
      { aPortId: "tee.vent", bPortId: "dry-rise.bottom" },
      { aPortId: "dry-rise.top", bPortId: "stack.terminal" },
    ],
    fixtures: [{ id: "lav", type: "lavatory", kind: "lavatory", drainPortId: "lav.out", airPortId: "tee.vent", ventMode: "dry", floodRimElevationIn: 20 }],
    terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal" },
  };
}

function crossingJoistSite(overrides: Partial<Lane3Opening> = {}): Lane3Site {
  const member: Member = {
    id: "member-1", kind: "joist", label: "Test joist",
    box: { min: { x: 5.75, y: 5.75, z: -2 }, max: { x: 6.25, y: 15, z: 16 } },
    engineered: false, bearing: false, depthIn: 9.25, thicknessIn: 0.5,
  };
  const opening: Lane3Opening = {
    id: "opening-1", memberId: member.id, memberKind: "joist", memberIndex: 1,
    center: { x: 6, y: 10.5, z: 0 }, diameterIn: 2.5, axis: "x", status: "existing", ...overrides,
  };
  return {
    members: [member], openings: [opening], fixtureOutlets: { lav: "wall" }, washerBoxes: [],
    constraints: { allowJoistPenetrations: false, allowStudPenetrations: true, allowSixteenthBends: false,
      allowBumpOut: false, minHoleClearanceAbovePlateIn: 2 },
    pipeClearanceIn: 0, holeClearanceIn: 0,
  };
}

function wallPlateSite(): Lane3Site {
  const plate: Member = {
    id: "plate-bottom", kind: "plate", label: "bottom plate",
    box: { min: { x: 0, y: 0, z: 0 }, max: { x: 80, y: 1.5, z: 3.5 } },
    engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5,
  };
  return {
    members: [plate], openings: [], fixtureOutlets: { lav: "wall" }, washerBoxes: [], wallAlong: "x",
    constraints: { allowJoistPenetrations: false, allowStudPenetrations: true, allowSixteenthBends: false,
      allowBumpOut: true, minHoleClearanceAbovePlateIn: 2 },
    pipeClearanceIn: 0, holeClearanceIn: 0,
  };
}

function rules(report: ReturnType<typeof checkPortNetwork>): string[] {
  return report.violations.map((finding) => finding.rule);
}

describe("lane3 checker blind spots", () => {
  it("rejects a route-supplied existing hole and competing move or enlarge claims", () => {
    const forgedSite = crossingJoistSite();
    forgedSite.openings[0].center = { x: 6, y: 10.25, z: 10 };
    const forged = dryVentNetwork();
    forged.pipes.find((item) => item.id === "lav-drain")!.penetrations = [{ memberId: "member-1", openingId: "moved-hole" }];
    forged.proposedOpenings = [{
      ...forgedSite.openings[0], id: "moved-hole", center: { x: 6, y: 10.25, z: 0 }, status: "existing",
    }];
    const forgedReport = checkPortNetwork(forged, forgedSite);
    expect(forgedReport.status).toBe("rejected");
    expect(forgedReport.violations.some((finding) =>
      finding.rule === "opening status" && finding.objectId === "moved-hole")).toBe(true);

    const competeSite = crossingJoistSite();
    competeSite.openings[0].center = { x: 6, y: 10.25, z: 10 };
    competeSite.constraints.allowJoistPenetrations = true;
    const compete = dryVentNetwork();
    compete.pipes.find((item) => item.id === "lav-drain")!.penetrations = [{ memberId: "member-1", openingId: "moved-hole" }];
    const moved = { ...competeSite.openings[0], id: "moved-hole", center: { x: 6, y: 10.25, z: 0 }, status: "proposed" as const };
    compete.proposedOpenings = [
      moved,
      { ...competeSite.openings[0], id: "enlarged-hole", status: "proposed", diameterIn: 2.75 },
    ];
    compete.modifications = [{
      id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: 10, cost: 3,
      memberId: "member-1", openingId: moved.id, replacesOpeningId: competeSite.openings[0].id,
      from: { ...competeSite.openings[0].center }, to: { ...moved.center },
    }, {
      id: "enlarge-mod", kind: "enlarge-hole", tier: 1, amountIn: 0.25, cost: 12,
      memberId: "member-1", openingId: "enlarged-hole", replacesOpeningId: competeSite.openings[0].id,
    }];
    const competeReport = checkPortNetwork(compete, competeSite);
    expect(competeReport.status).toBe("rejected");
    expect(competeReport.violations.some((finding) => finding.rule === "hole replacement competition")).toBe(true);
  });

  it("keeps an abandoned joist hole and rejects a 10-inch move when new joist holes are forbidden", () => {
    const network = dryVentNetwork();
    const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
    pipe.penetrations = [{ memberId: "member-1", openingId: "moved-hole" }];
    const site = crossingJoistSite();
    const moved = { ...site.openings[0], id: "moved-hole", center: { x: 6, y: 10.25, z: 10 }, status: "proposed" as const };
    network.proposedOpenings = [moved];
    const movedDistance = Math.hypot(0.25, 10);
    network.modifications = [{
      id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: movedDistance, cost: 3,
      memberId: "member-1", openingId: moved.id, replacesOpeningId: site.openings[0].id,
      from: { ...site.openings[0].center }, to: { ...moved.center },
    }];
    const rejected = checkPortNetwork(network, site);
    expect(rules(rejected)).toContain("move-hole new penetration");

    site.constraints.allowJoistPenetrations = true;
    const allowed = checkPortNetwork(network, site);
    expect(allowed.violations.some((finding) => finding.rule === "move-hole new penetration")).toBe(false);
    expect(allowed.violations.some((finding) => finding.rule === "joist hole separation")).toBe(false);

    const crowded = structuredClone(site);
    crowded.openings.push({ ...crowded.openings[0], id: "opening-2", center: { x: 6, y: 10.5, z: 3 } });
    expect(checkPortNetwork(network, crowded).violations.some((finding) => finding.rule === "joist hole separation")).toBe(true);
  });

  it("accepts a local overlapping joist-hole shift as reuse of the existing hole", () => {
    const network = dryVentNetwork();
    network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [{ memberId: "member-1", openingId: "moved-hole" }];
    const site = crossingJoistSite();
    const moved = { ...site.openings[0], id: "moved-hole", center: { x: 6, y: 10.25, z: 0 }, status: "proposed" as const };
    network.proposedOpenings = [moved];
    network.modifications = [{
      id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: 0.25, cost: 3,
      memberId: "member-1", openingId: moved.id, replacesOpeningId: site.openings[0].id,
      from: { ...site.openings[0].center }, to: { ...moved.center },
    }];
    expect(checkPortNetwork(network, site).violations).toEqual([]);
  });

  it("rejects a pipe or plate opening whose outside diameter breaks the wall face", () => {
    const network = dryVentNetwork();
    const site = wallPlateSite();
    const rise = network.ports.filter((item) => item.id === "dry-rise.bottom" || item.id === "dry-rise.top" ||
      item.id === "tee.vent" || item.id === "stack.terminal");
    for (const item of rise) item.point = { ...item.point, y: item.point.y < 20 ? 0.75 : 0.75, z: 0 };
    network.ports.find((item) => item.id === "dry-rise.bottom")!.point = { x: 12, y: 0.75, z: 0 };
    network.ports.find((item) => item.id === "tee.vent")!.point = { x: 12, y: 0.75, z: 0 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { x: 40, y: 0.75, z: 0 };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { x: 40, y: 0.75, z: 0 };
    network.pipes.find((item) => item.id === "dry-rise")!.penetrations = [
      { memberId: "plate-bottom", openingId: "stack-plate" },
    ];
    site.openings = [{
      id: "stack-plate", memberId: "plate-bottom", memberKind: "plate", memberIndex: 0,
      center: { x: 20, y: 0.75, z: 0 }, diameterIn: 2.375, axis: "y", status: "existing",
    }];
    alignPipeAxes(network, "dry-rise");
    const broken = checkPortNetwork(network, site);
    expect(broken.violations.some((finding) => finding.rule === "wall face breakout")).toBe(true);

    for (const item of network.ports) {
      if (item.point.z === 0 && item.point.y === 0.75) item.point = { ...item.point, z: 1.75 };
    }
    site.openings[0].center.z = 1.75;
    alignPipeAxes(network, "dry-rise");
    const centered = checkPortNetwork(network, site);
    expect(centered.violations.filter((finding) => finding.rule === "wall face breakout")).toEqual([]);
  });

  it("allows a declared wall-bump-out to cover a limited wall-face protrusion", () => {
    const network = dryVentNetwork();
    const site = wallPlateSite();
    network.ports.find((item) => item.id === "dry-rise.bottom")!.point = { x: 12, y: 0.75, z: 0 };
    network.ports.find((item) => item.id === "tee.vent")!.point = { x: 12, y: 0.75, z: 0 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { x: 40, y: 0.75, z: 0 };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { x: 40, y: 0.75, z: 0 };
    alignPipeAxes(network, "dry-rise");
    network.modifications = [{
      id: "wall-chase", kind: "bump-out", tier: 1, amountIn: 3.5, cost: 30,
      from: { x: 0, y: -1, z: -2 }, to: { x: 80, y: 4, z: 3.5 }, yellowLabel: "wall-bump-out",
    }];
    expect(checkPortNetwork(network, site).violations.filter((finding) => finding.rule === "wall face breakout")).toEqual([]);
  });

  it("rejects a dead-flat horizontal dry vent and accepts a 0.25 in/ft fall back to the drain", () => {
    const network = dryVentNetwork();
    const headerFrom = { x: 31.75, y: 30, z: 0 };
    const headerTo = { x: 43.75, y: 30, z: 0 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = headerFrom;
    network.ports.push(
      port("header.from", "air-header.1", "from", headerFrom, { x: -1, y: 0, z: 0 }),
      port("header.to", "air-header.1", "to", headerTo, { x: 1, y: 0, z: 0 }),
    );
    network.ports.find((item) => item.id === "stack.terminal")!.point = { ...headerTo };
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    network.connections.push(
      { aPortId: "dry-rise.top", bPortId: "header.from" },
      { aPortId: "header.to", bPortId: "stack.terminal" },
    );
    network.pipes.push({ id: "air-header.1", fromPortId: "header.from", toPortId: "header.to", sizeIn: 1.5, service: "dry-vent" });
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "air-header.1");
    expect(checkPortNetwork(network).violations.some((finding) =>
      finding.rule === "horizontal dry vent slope" && finding.objectId === "air-header.1")).toBe(true);

    const fall = 12 * 0.25 / 12;
    network.ports.find((item) => item.id === "header.to")!.point = { x: 43.75, y: 30 + fall, z: 0 };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { x: 43.75, y: 30 + fall, z: 0 };
    alignPipeAxes(network, "air-header.1");
    expect(checkPortNetwork(network).violations.filter((finding) => finding.rule === "horizontal dry vent slope")).toEqual([]);

    network.ports.find((item) => item.id === "header.to")!.point = { x: 43.75, y: 29.5, z: 0 };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { x: 43.75, y: 29.5, z: 0 };
    alignPipeAxes(network, "air-header.1");
    expect(checkPortNetwork(network).violations.some((finding) => finding.rule === "horizontal dry vent slope")).toBe(true);
  });

  it("keeps a vertical dry vent and a 45-degree rise free of the horizontal slope rule", () => {
    const report = checkPortNetwork(dryVentNetwork());
    expect(report.violations.filter((finding) => finding.rule === "horizontal dry vent slope")).toEqual([]);
    expect(report.violations).toEqual([]);
  });

  it("rejects overlapping or razor-thin fitting stubs and accepts a makeup with the minimum stub", () => {
    const tight = dryVentNetwork();
    tight.ports.find((item) => item.id === "lav.out")!.point = { x: 10, y: 10.08, z: 0 };
    tight.ports.find((item) => item.id === "lav-drain.from")!.point = { x: 10, y: 10.08, z: 0 };
    alignPipeAxes(tight, "lav-drain");
    const tightReport = checkPortNetwork(tight);
    expect(tightReport.violations.some((finding) => finding.rule === "fitting space" && finding.objectId === "lav-drain")).toBe(true);

    const clean = dryVentNetwork();
    expect(checkPortNetwork(clean).violations.filter((finding) => finding.rule === "fitting space")).toEqual([]);
    expect(MIN_PHYSICAL_STUB_IN).toBe(0.25);
  });

  it("enforces trap-arm length, fall, and slope from the rules tables", () => {
    expect(UPC_TRAP_ARM.maxIn[2]).toBe(60);
    const longArm = dryVentNetwork();
    longArm.ports.find((item) => item.id === "lav.out")!.point = { x: -60, y: 11.75, z: 0 };
    longArm.ports.find((item) => item.id === "lav-drain.from")!.point = { x: -60, y: 11.75, z: 0 };
    alignPipeAxes(longArm, "lav-drain");
    expect(checkPortNetwork(longArm).violations.some((finding) => finding.rule === "trap arm length")).toBe(true);

    const steepFall = dryVentNetwork();
    steepFall.ports.find((item) => item.id === "lav.out")!.point = { x: 0, y: 13, z: 0 };
    steepFall.ports.find((item) => item.id === "lav-drain.from")!.point = { x: 0, y: 13, z: 0 };
    alignPipeAxes(steepFall, "lav-drain");
    expect(checkPortNetwork(steepFall).violations.some((finding) => finding.rule === "trap arm fall")).toBe(true);

    const flat = dryVentNetwork();
    flat.ports.find((item) => item.id === "lav.out")!.point = { x: 0, y: 10, z: 0 };
    flat.ports.find((item) => item.id === "lav-drain.from")!.point = { x: 0, y: 10, z: 0 };
    alignPipeAxes(flat, "lav-drain");
    expect(checkPortNetwork(flat).violations.some((finding) =>
      finding.rule === "trap arm slope" || finding.rule === "minimum drain grade")).toBe(true);

    expect(checkPortNetwork(dryVentNetwork()).violations.filter((finding) => finding.rule.startsWith("trap arm"))).toEqual([]);
  });

  it("rejects a water closet on 2-inch drain and accepts a 3-inch WC drain", () => {
    const undersized = dryVentNetwork();
    undersized.fixtures[0].kind = "water-closet";
    undersized.fixtures[0].type = "water-closet";
    expect(checkPortNetwork(undersized).violations.some((finding) => finding.rule === "drain DFU size")).toBe(true);

    const sized = dryVentNetwork();
    sized.fixtures[0].kind = "water-closet";
    sized.fixtures[0].type = "water-closet";
    for (const pipe of sized.pipes.filter((item) => item.service === "drain")) pipe.sizeIn = 3;
    expect(checkPortNetwork(sized).violations.filter((finding) => finding.rule === "drain DFU size")).toEqual([]);

    const lav = dryVentNetwork();
    for (const pipe of lav.pipes.filter((item) => item.service === "drain")) pipe.sizeIn = 1.5;
    expect(checkPortNetwork(lav).violations.filter((finding) => finding.rule === "drain DFU size")).toEqual([]);
  });

  it("flags the saved shared-drain route for moved holes, wall-face breakout, flat headers, and tight stubs", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const loaded = loadBuiltinLane3Route("shared-drain");
    const report = checkPortNetwork(loaded.checkerNetwork!, adapted.site);
    expect(report.status).toBe("rejected");
    expect(report.violations.some((finding) => finding.rule === "move-hole new penetration")).toBe(true);
    expect(report.violations.some((finding) =>
      finding.rule === "wall face breakout" && (finding.objectId === "air-stack-rise" ||
        finding.objectId?.includes("plate-top")))).toBe(true);
    expect(report.violations.some((finding) =>
      finding.rule === "horizontal dry vent slope" && finding.objectId === "air-header.1")).toBe(true);
    expect(report.violations.some((finding) =>
      finding.rule === "horizontal dry vent slope" && finding.objectId === "air-header.2")).toBe(true);
    expect(report.violations.some((finding) => finding.rule === "fitting space")).toBe(true);
  });

  function reversePipeStorage(network: PortNetwork, pipeId: string): void {
    const pipe = network.pipes.find((item) => item.id === pipeId)!;
    [pipe.fromPortId, pipe.toPortId] = [pipe.toPortId, pipe.fromPortId];
    alignPipeAxes(network, pipeId);
  }

  function slopeRules(network: PortNetwork, pipeId: string) {
    return checkPortNetwork(network).violations.filter((finding) =>
      finding.rule === "horizontal dry vent slope" && finding.objectId === pipeId);
  }

  function elbowHeaderNetwork(headerEndY: number, storage: "fixture-to-stack" | "stack-to-fixture"): PortNetwork {
    const network = dryVentNetwork();
    const riseTop = { x: 12, y: 30, z: 0 };
    const headerEnd = { x: 24, y: headerEndY, z: 0 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { ...riseTop };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { ...headerEnd };
    network.ports.push(
      port("elbow.in", "vent-ell", "in", riseTop, { x: 0, y: -1, z: 0 }),
      port("elbow.out", "vent-ell", "out", riseTop, { x: -1, y: 0, z: 0 }),
      port("header.from", "air-header.1", "from", riseTop, { x: -1, y: 0, z: 0 }),
      port("header.to", "air-header.1", "to", headerEnd, { x: 1, y: 0, z: 0 }),
    );
    network.fittings.push({
      id: "vent-ell", type: "elbow",
      ports: [{ portId: "elbow.in", role: "in" }, { portId: "elbow.out", role: "out" }],
    });
    network.pipes.find((item) => item.id === "dry-rise")!.toPortId = "dry-rise.top";
    network.pipes.push({
      id: "air-header.1", fromPortId: "header.from", toPortId: "header.to", sizeIn: 1.5, service: "dry-vent",
    });
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    network.connections.push(
      { aPortId: "dry-rise.top", bPortId: "elbow.in" },
      { aPortId: "elbow.out", bPortId: "header.from" },
      { aPortId: "header.to", bPortId: "stack.terminal" },
    );
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "air-header.1");
    if (storage === "stack-to-fixture") reversePipeStorage(network, "air-header.1");
    return network;
  }

  function teeHeaderNetwork(headerEndY: number, storage: "fixture-to-stack" | "stack-to-fixture"): PortNetwork {
    const network = elbowHeaderNetwork(headerEndY, "fixture-to-stack");
    network.fittings = network.fittings.filter((fitting) => fitting.id !== "vent-ell");
    network.ports = network.ports.filter((item) => item.componentId !== "vent-ell");
    const riseTop = { x: 12, y: 30, z: 0 };
    const headerEnd = { x: 24, y: headerEndY, z: 0 };
    const fixtureEnd = { x: 0, y: headerEndY, z: 0 };
    network.ports.find((item) => item.id === "header.from")!.point = { ...riseTop };
    network.ports.find((item) => item.id === "header.to")!.point = { ...headerEnd };
    network.ports.push(
      port("tee-air.run-in", "air-tee", "run-in", riseTop, { x: 1, y: 0, z: 0 }),
      port("tee-air.run-out", "air-tee", "run-out", riseTop, { x: -1, y: 0, z: 0 }),
      port("tee-air.branch", "air-tee", "branch-in", riseTop, { x: 0, y: -1, z: 0 }),
      port("header.lav.from", "air-header.lav", "from", fixtureEnd, { x: -1, y: 0, z: 0 }),
      port("header.lav.to", "air-header.lav", "to", riseTop, { x: 1, y: 0, z: 0 }),
      port("lav2.out", "lav2", "drain", { x: 0, y: 10.5, z: 0 }, { x: 1, y: 0, z: 0 }),
      port("lav2-drain.from", "lav2-drain", "from", { x: 0, y: 10.5, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("lav2-drain.tee", "lav2-drain", "to", { x: 0, y: 10.25, z: 0 }, { x: 1, y: 0, z: 0 }),
      port("tee2.in", "tee2", "drain-in", { x: 0, y: 10.25, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("tee2.out", "tee2", "drain-out", { x: 0, y: 10.25, z: 0 }, { x: -1, y: 0, z: 0 }),
      port("tee2.vent", "tee2", "vent", { x: 0, y: 10.5, z: 0 }, { x: 0, y: 1, z: 0 }),
      port("dry-rise.lav2.from", "dry-rise.lav2", "from", { x: 0, y: 10.5, z: 0 }, { x: 0, y: -1, z: 0 }),
      port("dry-rise.lav2.to", "dry-rise.lav2", "to", fixtureEnd, { x: 0, y: 1, z: 0 }),
    );
    network.ports.find((item) => item.id === "lav.out")!.point = { x: 0, y: 10.5, z: 0 };
    network.fittings.push(
      { id: "air-tee", type: "tee", ports: [
        { portId: "tee-air.run-in", role: "run-in" },
        { portId: "tee-air.run-out", role: "run-out" },
        { portId: "tee-air.branch", role: "branch-in" },
      ] },
      { id: "tee2", type: "vent-takeoff", ports: [
        { portId: "tee2.in", role: "drain-in" },
        { portId: "tee2.out", role: "drain-out" },
        { portId: "tee2.vent", role: "vent" },
      ] },
    );
    network.pipes.push(
      { id: "air-header.lav", fromPortId: "header.lav.from", toPortId: "header.lav.to", sizeIn: 1.5, service: "dry-vent" },
      { id: "lav2-drain", fromPortId: "lav2-drain.from", toPortId: "lav2-drain.tee", sizeIn: 2, service: "drain",
        drainFlow: ["lav2-drain.from", "lav2-drain.tee"] },
      { id: "dry-rise.lav2", fromPortId: "dry-rise.lav2.from", toPortId: "dry-rise.lav2.to", sizeIn: 1.5, service: "dry-vent" },
    );
    network.fixtures.push({
      id: "lav2", type: "lavatory", kind: "lavatory", drainPortId: "lav2.out", airPortId: "tee2.vent",
      ventMode: "dry", floodRimElevationIn: 20,
    });
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].some((id) => id === "elbow.in" || id === "elbow.out" || id === "header.from"));
    network.connections.push(
      { aPortId: "dry-rise.top", bPortId: "tee-air.branch" },
      { aPortId: "tee-air.run-out", bPortId: "header.from" },
      { aPortId: "tee-air.run-in", bPortId: "header.lav.to" },
      { aPortId: "header.lav.from", bPortId: "dry-rise.lav2.to" },
      { aPortId: "dry-rise.lav2.from", bPortId: "tee2.vent" },
      { aPortId: "lav2.out", bPortId: "lav2-drain.from" },
      { aPortId: "lav2-drain.tee", bPortId: "tee2.in" },
      { aPortId: "tee2.out", bPortId: "main.terminal" },
    );
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "air-header.1");
    alignPipeAxes(network, "air-header.lav");
    alignPipeAxes(network, "dry-rise.lav2");
    alignPipeAxes(network, "lav2-drain");
    if (storage === "stack-to-fixture") reversePipeStorage(network, "air-header.1");
    return network;
  }

  it("grades horizontal dry vents through elbows and tees in both endpoint storage orders", () => {
    const fall = 12 * 0.25 / 12;
    for (const storage of ["fixture-to-stack", "stack-to-fixture"] as const) {
      expect(slopeRules(elbowHeaderNetwork(30 + fall, storage), "air-header.1")).toEqual([]);
      expect(slopeRules(elbowHeaderNetwork(30 - fall, storage), "air-header.1").length).toBeGreaterThan(0);
      expect(slopeRules(teeHeaderNetwork(30 + fall, storage), "air-header.1")).toEqual([]);
      expect(slopeRules(teeHeaderNetwork(30 - fall, storage), "air-header.1").length).toBeGreaterThan(0);
    }

    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const loaded = loadBuiltinLane3Route("shared-drain");
    const graded = structuredClone(loaded.checkerNetwork!);
    const drop = 8.84375 / 48;
    for (const id of ["air-header.2.to", "air-end.fixture-1.header"]) {
      graded.ports.find((item) => item.id === id)!.point.y -= drop;
    }
    alignPipeAxes(graded, "air-header.2");
    expect(checkPortNetwork(graded, adapted.site).violations.filter((finding) =>
      finding.rule === "horizontal dry vent slope" && finding.objectId === "air-header.2")).toEqual([]);
    reversePipeStorage(graded, "air-header.2");
    expect(checkPortNetwork(graded, adapted.site).violations.filter((finding) =>
      finding.rule === "horizontal dry vent slope" && finding.objectId === "air-header.2")).toEqual([]);
  });

  it("rejects a graded 1.5-inch elbow with a 0.5-inch header and never screens unresolved hub geometry", () => {
    const network = dryVentNetwork();
    const riseTop = { x: 12, y: 30, z: 0 };
    const headerEnd = { x: 12.5, y: 30 + 0.5 / 48, z: 0 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { ...riseTop };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { ...headerEnd };
    network.ports.push(
      port("elbow.in", "vent-ell", "in", riseTop, { x: 0, y: -1, z: 0 }),
      port("elbow.out", "vent-ell", "out", riseTop, { x: -1, y: 0, z: 0 }),
      port("header.from", "air-header.1", "from", riseTop, { x: -1, y: 0, z: 0 }),
      port("header.to", "air-header.1", "to", headerEnd, { x: 1, y: 0, z: 0 }),
    );
    network.fittings.push({
      id: "vent-ell", type: "elbow",
      ports: [{ portId: "elbow.in", role: "in" }, { portId: "elbow.out", role: "out" }],
    });
    network.pipes.push({
      id: "air-header.1", fromPortId: "header.from", toPortId: "header.to", sizeIn: 1.5, service: "dry-vent",
    });
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    network.connections.push(
      { aPortId: "dry-rise.top", bPortId: "elbow.in" },
      { aPortId: "elbow.out", bPortId: "header.from" },
      { aPortId: "header.to", bPortId: "stack.terminal" },
    );
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "air-header.1");
    expect(fittingHubFaces(network).unmatchedElbows).toEqual([]);
    expect(measurePipeMakeups(network).find((piece) => piece.pipeId === "air-header.1")?.gapIn).not.toBeNull();
    const graded = checkPortNetwork(network);
    expect(graded.status).not.toBe("screened");
    expect(graded.violations.some((finding) =>
      finding.rule === "fitting space" && finding.objectId === "air-header.1")).toBe(true);

    const unresolved = elbowHeaderNetwork(30.25, "fixture-to-stack");
    const header = unresolved.pipes.find((item) => item.id === "air-header.1")!;
    const from = unresolved.ports.find((item) => item.id === header.fromPortId)!;
    const to = unresolved.ports.find((item) => item.id === header.toPortId)!;
    to.point = { x: 12 + 12 * Math.cos(Math.PI / 6), y: 30 + 12 * Math.sin(Math.PI / 6), z: 0 };
    unresolved.ports.find((item) => item.id === "stack.terminal")!.point = { ...to.point };
    alignPipeAxes(unresolved, "air-header.1");
    expect(from.point).toEqual({ x: 12, y: 30, z: 0 });
    expect(fittingHubFaces(unresolved).unmatchedElbows).toContain("vent-ell");
    const unresolvedReport = checkPortNetwork(unresolved);
    expect(unresolvedReport.status).not.toBe("screened");
    expect(unresolvedReport.violations.some((finding) => finding.rule === "unresolved hub geometry")).toBe(true);
  });

  it("measures trap-arm fall from the P-trap outlet and enforces the non-WC minimum length", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const loaded = loadBuiltinLane3Route("shared-drain");
    const network = loaded.checkerNetwork!;
    const outlet = network.ports.find((item) => item.id === "p-trap.fixture-4.out")!.point;
    const tieIn = network.ports.find((item) => item.id === "arm.fixture-4.3.to")!.point;
    expect(outlet.y).toBeCloseTo(-4.185062305044086, 5);
    expect(outlet.y - tieIn.y).toBeCloseTo(0.76291, 4);
    const report = checkPortNetwork(network, adapted.site);
    expect(report.violations.some((finding) =>
      finding.rule === "trap arm fall" && finding.objectId === "fixture-4" &&
      Math.abs((finding.measured ?? 0) - 4.948) < 0.01)).toBe(false);
    expect(report.violations.filter((finding) =>
      finding.rule === "trap arm fall" && finding.objectId === "fixture-4")).toEqual([]);

    const shortArm = dryVentNetwork();
    const shortRun = 3.5;
    shortArm.ports.find((item) => item.id === "lav.out")!.point = { x: 12 - shortRun, y: 10 + shortRun * 0.25 / 12, z: 0 };
    shortArm.ports.find((item) => item.id === "lav-drain.from")!.point = { x: 12 - shortRun, y: 10 + shortRun * 0.25 / 12, z: 0 };
    alignPipeAxes(shortArm, "lav-drain");
    expect(checkPortNetwork(shortArm).violations.some((finding) =>
      finding.rule === "trap arm length" && finding.objectId === "lav")).toBe(true);

    const minArm = dryVentNetwork();
    const minRun = 3.8;
    minArm.ports.find((item) => item.id === "lav.out")!.point = { x: 12 - minRun, y: 10 + minRun * 0.25 / 12, z: 0 };
    minArm.ports.find((item) => item.id === "lav-drain.from")!.point = { x: 12 - minRun, y: 10 + minRun * 0.25 / 12, z: 0 };
    alignPipeAxes(minArm, "lav-drain");
    expect(checkPortNetwork(minArm).violations.filter((finding) =>
      finding.rule === "trap arm length" && finding.objectId === "lav")).toEqual([]);
  });

  function wallCavitySite(): Lane3Site {
    const site = wallPlateSite();
    site.members.push({
      id: "plate-top", kind: "plate", label: "top plate",
      box: { min: { x: 0, y: 90, z: 0 }, max: { x: 80, y: 91.5, z: 3.5 } },
      engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5,
    });
    return site;
  }

  function wallCavityVent(endZ: number): PortNetwork {
    const network = dryVentNetwork();
    for (const item of network.ports) {
      if (item.point.z === 0) item.point = { ...item.point, z: 1.75 };
    }
    network.ports.find((item) => item.id === "dry-rise.bottom")!.point = { x: 12, y: 10.25, z: 1.75 };
    network.ports.find((item) => item.id === "tee.vent")!.point = { x: 12, y: 10.25, z: 1.75 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { x: 12, y: 30, z: endZ };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { x: 12, y: 30, z: endZ };
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "lav-drain");
    alignPipeAxes(network, "main-drain");
    return network;
  }

  it("catches a swept wall-cavity exit and validates bump-out amount and permission", () => {
    const site = wallCavitySite();
    expect(checkPortNetwork(wallCavityVent(1.75), site).violations.filter((finding) =>
      finding.rule === "wall face breakout")).toEqual([]);
    expect(checkPortNetwork(wallCavityVent(9), site).violations.some((finding) =>
      finding.rule === "wall face breakout" && finding.objectId === "dry-rise")).toBe(true);
    expect(checkPortNetwork(wallCavityVent(3.5), site).violations.some((finding) =>
      finding.rule === "wall face breakout")).toBe(true);

    const broken = dryVentNetwork();
    const plateSite = wallPlateSite();
    for (const item of broken.ports) {
      if (item.id.startsWith("dry-rise") || item.id === "tee.vent" || item.id === "stack.terminal") {
        item.point = { ...item.point, y: 0.75, z: 0 };
      }
    }
    broken.ports.find((item) => item.id === "dry-rise.top")!.point = { x: 40, y: 0.75, z: 0 };
    broken.ports.find((item) => item.id === "stack.terminal")!.point = { x: 40, y: 0.75, z: 0 };
    alignPipeAxes(broken, "dry-rise");
    broken.modifications = [{
      id: "undersized-chase", kind: "bump-out", tier: 1, amountIn: 0.1, cost: 30,
      from: { x: 0, y: -1, z: 0 }, to: { x: 80, y: 4, z: 15 }, yellowLabel: "wall-bump-out",
    }];
    expect(checkPortNetwork(broken, plateSite).violations.some((finding) =>
      finding.rule === "wall face breakout")).toBe(true);

    const forbidden = structuredClone(broken);
    forbidden.modifications = [{
      id: "forbidden-chase", kind: "bump-out", tier: 1, amountIn: 3.5, cost: 30,
      from: { x: 0, y: -1, z: -2 }, to: { x: 80, y: 4, z: 3.5 }, yellowLabel: "wall-bump-out",
    }];
    plateSite.constraints.allowBumpOut = false;
    const forbiddenReport = checkPortNetwork(forbidden, plateSite);
    expect(forbiddenReport.status).toBe("rejected");
    expect(forbiddenReport.violations.some((finding) =>
      finding.rule === "bump-out permission" || finding.rule === "wall face breakout")).toBe(true);

    const chase = {
      id: "wall-chase", kind: "bump-out" as const, tier: 1 as const, amountIn: 3.5, cost: 30,
      from: { x: 0, y: 0, z: 0 }, to: { x: 30, y: 35, z: 7 }, yellowLabel: "wall-bump-out" as const,
    };
    const beyondChase = wallCavityVent(9);
    beyondChase.modifications = [chase];
    const beyondReport = checkPortNetwork(beyondChase, site);
    expect(beyondReport.status).toBe("rejected");
    expect(beyondReport.violations.some((finding) =>
      finding.rule === "wall face breakout" && finding.objectId === "dry-rise")).toBe(true);

    const insideChase = wallCavityVent(6);
    insideChase.modifications = [chase];
    expect(checkPortNetwork(insideChase, site).violations.filter((finding) =>
      finding.rule === "wall face breakout")).toEqual([]);

    const bentChase = {
      id: "bent-chase", kind: "bump-out" as const, tier: 1 as const, amountIn: 3.5, cost: 30,
      from: { x: 0, y: 0, z: 0 }, to: { x: 30, y: 45, z: 7 }, yellowLabel: "wall-bump-out" as const,
    };
    const bent = wallCavityVent(6);
    const elbow = { x: 12, y: 30, z: 6 };
    const stack = { x: 12, y: 40.960155, z: 22.970563 };
    bent.ports.find((item) => item.id === "dry-rise.top")!.point = { ...elbow };
    bent.ports.find((item) => item.id === "stack.terminal")!.point = { ...stack };
    bent.ports.push(
      port("elbow.in", "vent-ell", "in", elbow, { x: 0, y: -1, z: 0 }),
      port("elbow.out", "vent-ell", "out", elbow, { x: 0, y: 1, z: 0 }),
      port("air-header.from", "air-header.1", "from", elbow, { x: 0, y: -1, z: 0 }),
      port("air-header.to", "air-header.1", "to", stack, { x: 0, y: 1, z: 0 }),
    );
    bent.fittings.push({
      id: "vent-ell", type: "elbow",
      ports: [{ portId: "elbow.in", role: "in" }, { portId: "elbow.out", role: "out" }],
    });
    bent.pipes.push({
      id: "air-header.1", fromPortId: "air-header.from", toPortId: "air-header.to", sizeIn: 1.5, service: "dry-vent",
    });
    bent.connections = bent.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    bent.connections.push(
      { aPortId: "dry-rise.top", bPortId: "elbow.in" },
      { aPortId: "elbow.out", bPortId: "air-header.from" },
      { aPortId: "air-header.to", bPortId: "stack.terminal" },
    );
    alignPipeAxes(bent, "dry-rise");
    alignPipeAxes(bent, "air-header.1");
    bent.modifications = [bentChase];
    const bentReport = checkPortNetwork(bent, site);
    expect(bentReport.status).toBe("rejected");
    expect(bentReport.violations.some((finding) =>
      finding.rule === "wall face breakout" && finding.objectId === "air-header.1")).toBe(true);

    const tallControl = wallCavityVent(6);
    tallControl.modifications = [bentChase];
    expect(checkPortNetwork(tallControl, site).violations.filter((finding) =>
      finding.rule === "wall face breakout")).toEqual([]);
  });

  function sortedFindings(report: ReturnType<typeof checkPortNetwork>) {
    return [...report.violations, ...report.warnings, ...report.needsReview]
      .map((finding) => ({
        rule: finding.rule, objectId: finding.objectId, message: finding.message,
        measured: finding.measured, required: finding.required, severity: finding.severity,
      }))
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
  }

  function wallBreakoutKeys(report: ReturnType<typeof checkPortNetwork>): string[] {
    return report.violations
      .filter((finding) => finding.rule === "wall face breakout")
      .map((finding) => `${finding.objectId}|${finding.measured}`);
  }

  it("rejects a 22.5° chase extension the same way after reversing pipe order", () => {
    const site = wallPlateSite();
    site.constraints.allowSixteenthBends = true;
    site.members.push({
      id: "plate-top", kind: "plate", label: "top plate",
      box: { min: { x: 0, y: 91, z: 0 }, max: { x: 80, y: 92.5, z: 3.5 } },
      engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5,
    });
    const network = wallCavityVent(6);
    const riseTop = { x: 12, y: 90, z: 4.4 };
    const stack = { x: 12, y: 103.65991183, z: 10.59732270 };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { ...riseTop };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { ...stack };
    network.ports.push(
      port("elbow.in", "sixteenth", "in", riseTop, { x: 0, y: -1, z: 0 }),
      port("elbow.out", "sixteenth", "out", riseTop, { x: 0, y: 1, z: 0 }),
      port("extension.from", "extension", "from", riseTop, { x: 0, y: -1, z: 0 }),
      port("extension.to", "extension", "to", stack, { x: 0, y: 1, z: 0 }),
    );
    network.fittings.push({
      id: "sixteenth", type: "elbow",
      ports: [{ portId: "elbow.in", role: "in" }, { portId: "elbow.out", role: "out" }],
    });
    network.pipes.push({
      id: "extension", fromPortId: "extension.from", toPortId: "extension.to", sizeIn: 1.5, service: "dry-vent",
    });
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    network.connections.push(
      { aPortId: "dry-rise.top", bPortId: "elbow.in" },
      { aPortId: "elbow.out", bPortId: "extension.from" },
      { aPortId: "extension.to", bPortId: "stack.terminal" },
    );
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "extension");
    network.modifications = [{
      id: "wall-chase", kind: "bump-out", tier: 1, amountIn: 3.5, cost: 30,
      from: { x: 0, y: 0, z: 0 }, to: { x: 30, y: 94, z: 7 }, yellowLabel: "wall-bump-out",
    }];

    const forward = checkPortNetwork(network, site);
    const reversedNetwork = structuredClone(network);
    reversedNetwork.pipes = [...reversedNetwork.pipes].reverse();
    const reversed = checkPortNetwork(reversedNetwork, site);

    expect(forward.status).toBe("rejected");
    expect(reversed.status).toBe(forward.status);
    expect(sortedFindings(reversed)).toEqual(sortedFindings(forward));
    expect(forward.violations.some((finding) =>
      finding.rule === "wall face breakout" && finding.objectId === "extension")).toBe(true);
    expect(reversed.violations.some((finding) =>
      finding.rule === "wall face breakout" && finding.objectId === "extension")).toBe(true);
  });

  it("keeps shared-drain findings identical after reversing pipe order", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const loaded = loadBuiltinLane3Route("shared-drain");
    const network = loaded.checkerNetwork!;
    const forward = checkPortNetwork(network, adapted.site);
    const reversedNetwork = structuredClone(network);
    reversedNetwork.pipes = [...reversedNetwork.pipes].reverse();
    const reversed = checkPortNetwork(reversedNetwork, adapted.site);

    expect(reversed.status).toBe(forward.status);
    expect(sortedFindings(reversed)).toEqual(sortedFindings(forward));
    expect(new Set(wallBreakoutKeys(forward)).size).toBe(wallBreakoutKeys(forward).length);
    expect(new Set(wallBreakoutKeys(reversed)).size).toBe(wallBreakoutKeys(reversed).length);
  });

  function diagonalWallVent(startX: number, endX: number, endZ = 6): PortNetwork {
    const network = wallCavityVent(6);
    const shiftX = startX - 12;
    for (const item of network.ports) item.point = { ...item.point, x: item.point.x + shiftX };
    const end = { x: endX, y: 10.25 + Math.hypot(120, endZ - 1.75), z: endZ };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { ...end };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { ...end };
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "lav-drain");
    alignPipeAxes(network, "main-drain");
    return network;
  }

  function cornerWallVent(startX: number, endZ: number): PortNetwork {
    const network = wallCavityVent(6);
    const shiftX = startX - 12;
    for (const item of network.ports) item.point = { ...item.point, x: item.point.x + shiftX };
    const end = { x: startX - 20, y: 10.25 + Math.hypot(20, endZ - 1.75), z: endZ };
    network.ports.find((item) => item.id === "dry-rise.top")!.point = { ...end };
    network.ports.find((item) => item.id === "stack.terminal")!.point = { ...end };
    alignPipeAxes(network, "dry-rise");
    alignPipeAxes(network, "lav-drain");
    alignPipeAxes(network, "main-drain");
    return network;
  }

  function swapWallAxes(site: Lane3Site, network: PortNetwork): void {
    site.wallAlong = "z";
    for (const member of site.members) {
      member.box = {
        min: { x: member.box.min.z, y: member.box.min.y, z: member.box.min.x },
        max: { x: member.box.max.z, y: member.box.max.y, z: member.box.max.x },
      };
    }
    for (const item of network.ports) {
      item.point = { x: item.point.z, y: item.point.y, z: item.point.x };
    }
    for (const pipe of network.pipes) alignPipeAxes(network, pipe.id);
  }

  it("does not flag a diagonal vent that clears the end of the wall", () => {
    const site = wallCavitySite();
    const miss = diagonalWallVent(180, 60);
    const missReversed = structuredClone(miss);
    missReversed.pipes = [...missReversed.pipes].reverse();
    for (const network of [miss, missReversed]) {
      const report = checkPortNetwork(network, site);
      expect(report.status).toBe("screened");
      expect(report.violations.filter((finding) => finding.rule === "wall face breakout")).toEqual([]);
    }

    const overlap = diagonalWallVent(152, 32);
    const overlapReversed = structuredClone(overlap);
    overlapReversed.pipes = [...overlapReversed.pipes].reverse();
    for (const network of [overlap, overlapReversed]) {
      const report = checkPortNetwork(network, site);
      expect(report.status).toBe("rejected");
      expect(report.violations.some((finding) =>
        finding.rule === "wall face breakout" && finding.objectId === "dry-rise")).toBe(true);
    }
  });

  it("clips wall depth contact to the common cavity interval", () => {
    const cases = [
      { startX: 152, endZ: 20, reject: false },
      { startX: 92, endZ: 20, reject: true },
      { startX: 24, endZ: 5, reject: false },
      { startX: 24, endZ: 6, reject: true },
    ] as const;
    for (const mirrored of [false, true]) {
      for (const sample of cases) {
        const site = wallCavitySite();
        const network = diagonalWallVent(sample.startX, sample.startX - 120, sample.endZ);
        if (mirrored) swapWallAxes(site, network);
        const reversed = structuredClone(network);
        reversed.pipes = [...reversed.pipes].reverse();
        for (const candidate of [network, reversed]) {
          const report = checkPortNetwork(candidate, site);
          if (sample.reject) {
            expect(report.status).toBe("rejected");
            expect(report.violations.some((finding) =>
              finding.rule === "wall face breakout" && finding.objectId === "dry-rise")).toBe(true);
          } else {
            expect(report.status).toBe("screened");
            expect(report.violations.filter((finding) => finding.rule === "wall face breakout")).toEqual([]);
          }
        }
      }
    }
  });

  it("requires finite wall-face contact before flagging a corner clearance", () => {
    const cases = [
      { startX: 83.5, endZ: 21.75, reject: false },
      { startX: 83, endZ: 21.75, reject: true },
      { startX: 12, endZ: 3, reject: false },
      { startX: 13, endZ: 3, reject: true },
    ] as const;
    for (const mirrored of [false, true]) {
      for (const sample of cases) {
        const site = wallCavitySite();
        const network = cornerWallVent(sample.startX, sample.endZ);
        if (mirrored) swapWallAxes(site, network);
        const reversed = structuredClone(network);
        reversed.pipes = [...reversed.pipes].reverse();
        for (const candidate of [network, reversed]) {
          const report = checkPortNetwork(candidate, site);
          if (sample.reject) {
            expect(report.status).toBe("rejected");
            expect(report.violations.some((finding) =>
              finding.rule === "wall face breakout" && finding.objectId === "dry-rise")).toBe(true);
          } else {
            expect(report.status).toBe("screened");
            expect(report.violations.filter((finding) => finding.rule === "wall face breakout")).toEqual([]);
          }
        }
      }
    }
  });

  it("keeps an original joist hole until a unique containing enlargement is present", () => {
    const movedNetwork = () => {
      const network = dryVentNetwork();
      network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [{ memberId: "member-1", openingId: "moved-hole" }];
      const moved = { ...crossingJoistSite().openings[0], id: "moved-hole", center: { x: 6, y: 10.25, z: 0 },
        status: "proposed" as const };
      network.proposedOpenings = [moved];
      return { network, moved };
    };
    const site = crossingJoistSite();
    site.openings[0].center = { x: 6, y: 10.25, z: 3 };
    site.constraints.allowJoistPenetrations = true;
    const { network, moved } = movedNetwork();
    network.modifications = [{
      id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: 3, cost: 3,
      memberId: "member-1", openingId: moved.id, replacesOpeningId: site.openings[0].id,
      from: { ...site.openings[0].center }, to: { ...moved.center },
    }, {
      id: "dangling-enlarge", kind: "enlarge-hole", tier: 1, amountIn: 0.5, cost: 12,
      memberId: "member-1", openingId: "missing-hole", replacesOpeningId: site.openings[0].id,
    }];
    const dangling = checkPortNetwork(network, site);
    expect(dangling.status).not.toBe("screened");
    expect(dangling.violations.some((finding) =>
      finding.rule === "hole enlargement replacement" || finding.rule === "hole replacement competition")).toBe(true);
    expect(dangling.violations.some((finding) => finding.rule === "joist hole separation")).toBe(true);

    const selfReplace = movedNetwork();
    selfReplace.network.modifications = [{
      id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: 3, cost: 3,
      memberId: "member-1", openingId: selfReplace.moved.id, replacesOpeningId: site.openings[0].id,
      from: { ...site.openings[0].center }, to: { ...selfReplace.moved.center },
    }, {
      id: "self-enlarge", kind: "enlarge-hole", tier: 1, amountIn: 0.5, cost: 12,
      memberId: "member-1", openingId: site.openings[0].id, replacesOpeningId: site.openings[0].id,
    }];
    const selfReplaceReport = checkPortNetwork(selfReplace.network, site);
    expect(selfReplaceReport.status).not.toBe("screened");
    expect(selfReplaceReport.violations.some((finding) =>
      finding.rule === "hole enlargement replacement" || finding.rule === "hole replacement competition")).toBe(true);
    expect(selfReplaceReport.violations.some((finding) => finding.rule === "joist hole separation")).toBe(true);

    const competing = movedNetwork();
    competing.network.proposedOpenings!.push({
      ...site.openings[0], id: "enlarged-a", status: "proposed", diameterIn: 3,
    }, {
      ...site.openings[0], id: "enlarged-b", status: "proposed", diameterIn: 3,
    });
    competing.network.modifications = [{
      id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: 3, cost: 3,
      memberId: "member-1", openingId: competing.moved.id, replacesOpeningId: site.openings[0].id,
      from: { ...site.openings[0].center }, to: { ...competing.moved.center },
    }, {
      id: "enlarge-a", kind: "enlarge-hole", tier: 1, amountIn: 0.5, cost: 12,
      memberId: "member-1", openingId: "enlarged-a", replacesOpeningId: site.openings[0].id,
    }, {
      id: "enlarge-b", kind: "enlarge-hole", tier: 1, amountIn: 0.5, cost: 12,
      memberId: "member-1", openingId: "enlarged-b", replacesOpeningId: site.openings[0].id,
    }];
    const competingReport = checkPortNetwork(competing.network, site);
    expect(competingReport.status).not.toBe("screened");
    expect(competingReport.violations.some((finding) =>
      finding.rule === "hole enlargement replacement" || finding.rule === "hole replacement competition")).toBe(true);

    const valid = dryVentNetwork();
    valid.pipes.find((item) => item.id === "lav-drain")!.penetrations = [{ memberId: "member-1", openingId: "enlarged-hole" }];
    const validSite = crossingJoistSite();
    validSite.constraints.allowJoistPenetrations = true;
    const original = validSite.openings[0];
    valid.proposedOpenings = [{ ...original, id: "enlarged-hole", status: "proposed", diameterIn: 3 }];
    valid.modifications = [{
      id: "enlarge-mod", kind: "enlarge-hole", tier: 1, amountIn: 0.5, cost: 12,
      memberId: "member-1", openingId: "enlarged-hole", replacesOpeningId: original.id,
    }];
    const validReport = checkPortNetwork(valid, validSite);
    expect(validReport.violations.filter((finding) =>
      finding.rule === "hole enlargement replacement" || finding.rule === "hole enlargement containment" ||
      finding.rule === "joist hole separation")).toEqual([]);
  });

  it("rejects DFU table overflow instead of falling back to the fixture minimum", () => {
    expect(minimumDrainSizeForLoad(18, 6, false)).toBeUndefined();
    expect(minimumDrainSizeForLoad(217, 0, false)).toBeUndefined();

    const overflowWc = dryVentNetwork();
    overflowWc.fixtures[0].kind = "water-closet";
    overflowWc.fixtures[0].type = "water-closet";
    for (const pipe of overflowWc.pipes.filter((item) => item.service === "drain")) pipe.sizeIn = 4;
    for (let index = 1; index < 6; index++) {
      overflowWc.fixtures.push({
        ...overflowWc.fixtures[0], id: `wc-${index}`, drainPortId: overflowWc.fixtures[0].drainPortId,
      });
    }
    expect(checkPortNetwork(overflowWc).violations.some((finding) =>
      finding.rule === "drain DFU size" && (finding.message.includes("exceeds") || finding.measured === 18))).toBe(true);

    const overflowDfu = dryVentNetwork();
    for (const pipe of overflowDfu.pipes.filter((item) => item.service === "drain")) pipe.sizeIn = 4;
    for (let index = 1; index < 217; index++) {
      overflowDfu.fixtures.push({
        ...overflowDfu.fixtures[0], id: `lav-${index}`, drainPortId: overflowDfu.fixtures[0].drainPortId,
      });
    }
    expect(checkPortNetwork(overflowDfu).violations.some((finding) =>
      finding.rule === "drain DFU size" && finding.message.includes("exceeds"))).toBe(true);
  });

  it("screens a short ABS main stub and rejects the same PVC makeup", () => {
    const network = dryVentNetwork();
    network.fixtures[0].kind = "water-closet";
    network.fixtures[0].type = "water-closet";
    for (const pipe of network.pipes.filter((item) => item.service === "drain")) pipe.sizeIn = 3;
    const end = { x: 13.98, y: 10 - 1.98 / 48, z: 0 };
    network.ports.find((item) => item.id === "main.end")!.point = { ...end };
    network.ports.find((item) => item.id === "main.terminal")!.point = { ...end };
    alignPipeAxes(network, "main-drain");
    alignPipeAxes(network, "lav-drain");
    alignPipeAxes(network, "dry-rise");
    const emptySite: Lane3Site = {
      members: [], openings: [], fixtureOutlets: { lav: "floor" }, washerBoxes: [],
      constraints: { allowJoistPenetrations: false, allowStudPenetrations: true, allowSixteenthBends: false,
        allowBumpOut: false, minHoleClearanceAbovePlateIn: 2 },
      pipeClearanceIn: 0, holeClearanceIn: 0,
    };
    const absGap = measurePipeMakeups(network, "ABS").find((piece) => piece.pipeId === "main-drain")?.gapIn;
    const pvcGap = measurePipeMakeups(network, "PVC").find((piece) => piece.pipeId === "main-drain")?.gapIn;
    expect(absGap).toBeCloseTo(0.26168, 5);
    expect(pvcGap).toBeCloseTo(0.23043, 5);
    expect(absGap!).toBeGreaterThanOrEqual(MIN_PHYSICAL_STUB_IN);
    expect(pvcGap!).toBeLessThan(MIN_PHYSICAL_STUB_IN);
    expect(checkPortNetwork(network, emptySite, "ABS").status).toBe("screened");
    const pvcCheck = checkPortNetwork(network, emptySite, "PVC");
    expect(pvcCheck.status).toBe("rejected");
    expect(pvcCheck.violations.some((finding) =>
      finding.rule === "fitting space" && finding.objectId === "main-drain")).toBe(true);

    const loaded = (materialSite: Lane3Site): LoadedLane3Route => ({
      title: "short-main-stub", source: "test", saved: network, network, checkerNetwork: network,
      conversionError: null, siteOverride: materialSite, coordinateNotes: [],
    });
    const absJob = { ...(bathroom.job as unknown as JobInput), material: "ABS" as const };
    const pvcJob = { ...(bathroom.job as unknown as JobInput), material: "PVC" as const };
    expect(inspectLane3Route(absJob, loaded(emptySite)).check?.status).toBe("screened");
    const pvcInspect = inspectLane3Route(pvcJob, loaded(emptySite));
    expect(pvcInspect.check?.status).toBe("rejected");
    expect(pvcInspect.check?.violations.some((finding) =>
      finding.rule === "fitting space" && finding.objectId === "main-drain")).toBe(true);
  });
});
