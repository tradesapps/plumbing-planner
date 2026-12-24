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
import { MIN_PHYSICAL_STUB_IN } from "../src/lane3/fitting-hub-faces";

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
});
