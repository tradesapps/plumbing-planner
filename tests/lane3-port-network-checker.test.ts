import { describe, expect, it } from "vitest";
import { checkPortNetwork, type NetworkFitting, type NetworkPipe, type NetworkPort, type PortNetwork } from "../src/lane3/port-network-checker";
import { checkCandidate, type CheckJob, type CandidateRoute } from "../src/lane3/independent-checker";
import type { Lane3Opening, Lane3Site } from "../src/lane3/site";
import type { Member } from "../src/types";

function port(id: string, componentId: string, role: string, point: NetworkPort["point"], axis: NetworkPort["axis"]): NetworkPort {
  return { id, componentId, role, point, axis };
}

function dryVentNetwork(): PortNetwork {
  const start = { x: 12, y: 10.25, z: 0 };
  const rimPort = { x: 31.75, y: 30, z: 0 };
  const diagonal = { x: 1 / Math.sqrt(2), y: 1 / Math.sqrt(2), z: 0 };
  const pipes: NetworkPipe[] = [
    { id: "lav-drain", fromPortId: "lav-drain.from", toPortId: "lav-drain.tee", sizeIn: 2, service: "drain", drainFlow: ["lav-drain.from", "lav-drain.tee"] },
    { id: "main-drain", fromPortId: "main-drain.tee", toPortId: "main.end", sizeIn: 2, service: "drain", drainFlow: ["main-drain.tee", "main.end"] },
    { id: "dry-rise", fromPortId: "tee.vent", toPortId: "dry-rise.top", sizeIn: 1.5, service: "dry-vent" },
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
  const ports = [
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
  ];
  pipes[2].fromPortId = "dry-rise.bottom";
  return {
    ports,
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
    fixtures: [{ id: "lav", type: "lavatory", kind: "other", drainPortId: "lav.out", airPortId: "tee.vent", ventMode: "dry", floodRimElevationIn: 20 }],
    terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal" },
  };
}

function dryVentNetworkWithTwoDrains(): PortNetwork {
  const network = dryVentNetwork();
  const main = network.pipes.find((pipe) => pipe.id === "main-drain")!;
  const mainEnd = network.ports.find((item) => item.id === main.toPortId)!;
  const mainStart = network.ports.find((item) => item.id === main.fromPortId)!;
  const split = { x: 21, y: 9.8125, z: 0 };
  const wyeIn = port("drain-wye.in", "drain-wye", "run-in", split, { x: -1, y: 0, z: 0 });
  const wyeOut = port("drain-wye.out", "drain-wye", "run-out", split, { x: 1, y: 0, z: 0 });
  const branchAxis = { x: -Math.SQRT1_2, y: 0, z: Math.SQRT1_2 };
  const wyeBranch = port("drain-wye.branch", "drain-wye", "branch-in", split, branchAxis);
  const outletPoint = { x: split.x + branchAxis.x * 4, y: 10, z: split.z + branchAxis.z * 4 };
  const secondOutlet = port("second.out", "second-fixture", "drain", outletPoint, { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 });
  const branchFrom = port("second-pipe.from", "second-pipe", "from", outletPoint, { x: -Math.SQRT1_2, y: 0, z: Math.SQRT1_2 });
  const branchTo = port("second-pipe.to", "second-pipe", "to", split, { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 });
  const mainATo = port("main-a.to", "main-a", "to", split, { x: 1, y: -1 / 48, z: 0 });
  mainStart.componentId = "main-a";
  mainEnd.componentId = "main-b";
  main.id = "main-a";
  main.fromPortId = mainStart.id;
  main.toPortId = mainATo.id;
  main.drainFlow = [mainStart.id, mainATo.id];
  const mainBFrom = port("main-b.from", "main-b", "from", split, { x: -1, y: 1 / 48, z: 0 });
  mainBFrom.point = split;
  mainEnd.point = { ...mainEnd.point };
  network.ports.push(wyeIn, wyeOut, wyeBranch, secondOutlet, branchFrom, branchTo, mainATo, mainBFrom);
  network.pipes.push(
    { id: "main-b", fromPortId: mainBFrom.id, toPortId: mainEnd.id, sizeIn: 2, service: "drain", drainFlow: [mainBFrom.id, mainEnd.id] },
    { id: "second-pipe", fromPortId: branchFrom.id, toPortId: branchTo.id, sizeIn: 2, service: "drain", drainFlow: [branchFrom.id, branchTo.id] },
  );
  network.fittings.push({ id: "drain-wye", type: "wye", ports: [
    { portId: wyeIn.id, role: "run-in" },
    { portId: wyeOut.id, role: "run-out" },
    { portId: wyeBranch.id, role: "branch-in" },
  ] });
  network.connections = network.connections.filter((connection) =>
    ![connection.aPortId, connection.bPortId].includes("main.end"));
  network.connections.push(
    { aPortId: mainATo.id, bPortId: wyeIn.id },
    { aPortId: wyeOut.id, bPortId: mainBFrom.id },
    { aPortId: secondOutlet.id, bPortId: branchFrom.id },
    { aPortId: branchTo.id, bPortId: wyeBranch.id },
    { aPortId: mainEnd.id, bPortId: "main.terminal" },
  );
  network.fixtures.push({
    id: "second-fixture",
    type: "lavatory",
    kind: "other",
    drainPortId: secondOutlet.id,
    airPortId: "tee.vent",
    ventMode: "dry",
    floodRimElevationIn: 20,
  });
  alignPipeAxes(network, "main-a");
  alignPipeAxes(network, "main-b");
  alignPipeAxes(network, "second-pipe");
  return network;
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
    const mateId = network.connections.find((connection) => connection.aPortId === endpoint.id || connection.bPortId === endpoint.id);
    if (!mateId) continue;
    const otherId = mateId.aPortId === endpoint.id ? mateId.bPortId : mateId.aPortId;
    const other = network.ports.find((item) => item.id === otherId)!;
    other.axis = { x: -endpoint.axis.x, y: -endpoint.axis.y, z: -endpoint.axis.z };
  }
}

function clearanceProbeNetwork(segments: Array<{ id: string; from: NetworkPort["point"]; to: NetworkPort["point"]; sizeIn?: number }>): PortNetwork {
  const ports: NetworkPort[] = [];
  const pipes: NetworkPipe[] = [];
  const connections: PortNetwork["connections"] = [];
  for (const segment of segments) {
    const delta = { x: segment.to.x - segment.from.x, y: segment.to.y - segment.from.y,
      z: segment.to.z - segment.from.z };
    const magnitude = Math.hypot(delta.x, delta.y, delta.z);
    const axis = { x: delta.x / magnitude, y: delta.y / magnitude, z: delta.z / magnitude };
    const from = port(`${segment.id}.from`, segment.id, "from", segment.from, { x: -axis.x, y: -axis.y, z: -axis.z });
    const to = port(`${segment.id}.to`, segment.id, "to", segment.to, axis);
    const fromJoint = port(`${segment.id}.from-joint`, `${segment.id}.joint`, "from", segment.from, axis);
    const toJoint = port(`${segment.id}.to-joint`, `${segment.id}.joint`, "to", segment.to,
      { x: -axis.x, y: -axis.y, z: -axis.z });
    ports.push(from, to, fromJoint, toJoint);
    pipes.push({ id: segment.id, fromPortId: from.id, toPortId: to.id, sizeIn: segment.sizeIn ?? 2,
      service: "drain", drainFlow: [from.id, to.id] });
    connections.push({ aPortId: from.id, bPortId: fromJoint.id }, { aPortId: to.id, bPortId: toJoint.id });
  }
  return { ports, pipes, fittings: [], connections, fixtures: [],
    terminals: { drainPortId: ports[0]?.id ?? "", airPortId: ports[1]?.id ?? "" } };
}

function crossingSite(kind: Member["kind"] = "stud", openingOverrides: Partial<Lane3Opening> = {}): Lane3Site {
  const member: Member = {
    id: "member-1", kind, label: "Test framing", box: {
      min: { x: 5.75, y: 5, z: -2 }, max: { x: 6.25, y: 15, z: 2 },
    }, engineered: false, bearing: false, depthIn: kind === "joist" ? 10 : 5.5, thicknessIn: 0.5,
  };
  const opening: Lane3Opening = {
    id: "opening-1", memberId: member.id, memberKind: kind, memberIndex: 1,
    center: { x: 6, y: 10.25, z: 0 }, diameterIn: 2.5, axis: "x", status: "existing", ...openingOverrides,
  };
  return { members: [member], openings: [opening], fixtureOutlets: { lav: "wall" }, washerBoxes: [],
    constraints: { allowJoistPenetrations: false, allowStudPenetrations: true, allowSixteenthBends: false,
      allowBumpOut: false, minHoleClearanceAbovePlateIn: 2 }, pipeClearanceIn: 0, holeClearanceIn: 0 };
}

function independentFramingCheck(network: PortNetwork, site: Lane3Site): ReturnType<typeof checkCandidate> {
  const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
  const from = network.ports.find((item) => item.id === pipe.fromPortId)!.point;
  const to = network.ports.find((item) => item.id === pipe.toPortId)!.point;
  const member = site.members[0];
  const opening = site.openings[0];
  const job: CheckJob = {
    terminals: { drain: pipe.toPortId, vent: pipe.fromPortId }, fixtures: [],
    outsideDiameterIn: { "2": 2.375 }, rules: { minimumPipeClearanceIn: 0 },
    framingObstacles: [{ id: member.id, min: member.box.min, max: member.box.max, penetrationAxis: "x" }],
    openings: [{ id: opening.id, memberId: member.id, diameterIn: opening.diameterIn,
      centerDepthIn: opening.center.y - member.box.min.y, alongIn: opening.center.z, axis: "x",
      center: opening.center, status: "existing" }],
    structuralMembers: [{ id: member.id, kind: member.kind === "joist" ? "joist" : "stud",
      depthIn: member.depthIn, bearing: member.bearing }],
  };
  const route: CandidateRoute = {
    nodes: [{ id: pipe.fromPortId, point: from }, { id: pipe.toPortId, point: to }],
    segments: [{ id: pipe.id, from: pipe.fromPortId, to: pipe.toPortId, size: pipe.sizeIn,
      services: ["drain"], drainFlow: pipe.drainFlow }],
    penetrations: pipe.penetrations?.map((use) => ({ id: `${pipe.id}/${use.openingId}`,
      openingId: use.openingId, segmentId: pipe.id })),
  };
  return checkCandidate(job, route);
}

function threeElbowDryVentNetwork(): PortNetwork {
  const network = dryVentNetwork();
  const headerRise = 8 * 0.25 / 12;
  const points = [
    { x: 16, y: 14.25, z: 0 },
    { x: 16, y: 22.25, z: 0 },
    { x: 16, y: 22.25 + headerRise, z: 8 },
    { x: 16, y: 30, z: 8 },
  ];
  const oldTop = network.ports.find((item) => item.id === "dry-rise.top")!;
  oldTop.point = points[0];
  const stack = network.ports.find((item) => item.id === "stack.terminal")!;
  stack.point = points[3];
  stack.axis = { x: 0, y: -1 / Math.sqrt(2), z: 1 / Math.sqrt(2) };
  const elbows = points.slice(0, 3).map((point, index) => ({
    input: port(`elbow-${index + 1}.in`, `elbow-${index + 1}`, "in", point, { x: 0, y: 0, z: 0 }),
    output: port(`elbow-${index + 1}.out`, `elbow-${index + 1}`, "out", point, { x: 0, y: 0, z: 0 }),
  }));
  const risePipes = points.slice(1).map((point, index) => ({
    from: port(`dry-rise-${index + 2}.from`, `dry-rise-${index + 2}`, "from", points[index], { x: 0, y: 0, z: 0 }),
    to: port(`dry-rise-${index + 2}.to`, `dry-rise-${index + 2}`, "to", point, { x: 0, y: 0, z: 0 }),
  }));
  const oldDryRiseTop = oldTop;
  const firstElbow = elbows[0];
  const secondElbow = elbows[1];
  const thirdElbow = elbows[2];
  const stackPipeTop = risePipes[2].to;
  network.ports.push(...elbows.flatMap(({ input, output }) => [input, output]), ...risePipes.flatMap(({ from, to }) => [from, to]));
  network.pipes.push(...risePipes.map(({ from, to }, index) => ({
    id: `dry-rise-${index + 2}`,
    fromPortId: from.id,
    toPortId: to.id,
    sizeIn: 1.5,
    service: "dry-vent" as const,
  })));
  network.fittings.push(...elbows.map(({ input, output }, index) => ({
    id: `elbow-${index + 1}`,
    type: "elbow" as const,
    ports: [{ portId: input.id, role: "in" }, { portId: output.id, role: "out" }],
  })));
  network.connections = network.connections.filter((connection) =>
    ![connection.aPortId, connection.bPortId].includes("dry-rise.top"));
  network.connections.push(
    { aPortId: oldDryRiseTop.id, bPortId: firstElbow.input.id },
    { aPortId: firstElbow.output.id, bPortId: risePipes[0].from.id },
    { aPortId: risePipes[0].to.id, bPortId: secondElbow.input.id },
    { aPortId: secondElbow.output.id, bPortId: risePipes[1].from.id },
    { aPortId: risePipes[1].to.id, bPortId: thirdElbow.input.id },
    { aPortId: thirdElbow.output.id, bPortId: risePipes[2].from.id },
    { aPortId: stackPipeTop.id, bPortId: stack.id },
  );
  alignPipeAxes(network, "dry-rise");
  for (let index = 0; index < risePipes.length; index++) alignPipeAxes(network, `dry-rise-${index + 2}`);
  return network;
}

function mixedDirectElbowWetVentNetwork(): PortNetwork {
  const network = dryVentNetworkWithTwoDrains();
  const headerRise = 8 * 0.25 / 12;
  const p0 = { x: 12, y: 18.25, z: 0 };
  const p1 = { x: 16, y: 22.25, z: 0 };
  const p2 = { x: 16, y: 22.25 + headerRise, z: 8 };
  const p3 = { x: 16, y: 30.25, z: 8 };
  const p4 = { x: 16, y: 34.25, z: 8 };
  const riseTop = network.ports.find((item) => item.id === "dry-rise.top")!;
  riseTop.point = p0;
  const stack = network.ports.find((item) => item.id === "stack.terminal")!;
  stack.point = p4;
  const a = Math.SQRT1_2;
  const elbows = [
    {
      input: port("elbow-1.in", "elbow-1", "in", p0, { x: 0, y: -1, z: 0 }),
      output: port("elbow-1.out", "elbow-1", "out", p1, { x: a, y: a, z: 0 }),
    },
    {
      input: port("elbow-2.in", "elbow-2", "in", p1, { x: -a, y: -a, z: 0 }),
      output: port("elbow-2.out", "elbow-2", "out", p2, { x: 0, y: 0, z: 1 }),
    },
    {
      input: port("elbow-3.in", "elbow-3", "in", p2, { x: 0, y: 0, z: -1 }),
      output: port("elbow-3.out", "elbow-3", "out", p3, { x: 0, y: 1, z: 0 }),
    },
  ];
  const finalFrom = port("dry-rise-final.from", "dry-rise-final", "from", p3, { x: 0, y: -1, z: 0 });
  const finalTo = port("dry-rise-final.to", "dry-rise-final", "to", p4, { x: 0, y: 1, z: 0 });
  const wetFixture = network.fixtures.find((fixture) => fixture.id === "second-fixture")!;
  wetFixture.ventMode = "wet";
  wetFixture.airPortId = "tee.out";
  network.ports.push(...elbows.flatMap(({ input, output }) => [input, output]), finalFrom, finalTo);
  network.pipes.push({ id: "dry-rise-final", fromPortId: finalFrom.id, toPortId: finalTo.id, sizeIn: 1.5, service: "dry-vent" });
  const elbowFittings = elbows.map(({ input, output }, index): NetworkFitting => ({
    id: `elbow-${index + 1}`,
    type: "elbow",
    ports: [{ portId: input.id, role: "in" }, { portId: output.id, role: "out" }],
  }));
  const originalFittings = network.fittings;
  network.fittings = [originalFittings[0], originalFittings[1], elbowFittings[1], elbowFittings[0], elbowFittings[2]];
  network.connections = network.connections.filter((connection) =>
    ![connection.aPortId, connection.bPortId].includes("dry-rise.top") &&
    ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
  network.connections.push(
    { aPortId: "dry-rise.top", bPortId: elbows[0].input.id },
    { aPortId: elbows[0].output.id, bPortId: elbows[1].input.id },
    { aPortId: elbows[1].output.id, bPortId: elbows[2].input.id },
    { aPortId: elbows[2].output.id, bPortId: finalFrom.id },
    { aPortId: finalTo.id, bPortId: stack.id },
  );
  alignPipeAxes(network, "dry-rise");
  alignPipeAxes(network, "dry-rise-final");
  return network;
}

function reverseOrderedDirectElbowDryVentNetwork(riseAfterChain: boolean): PortNetwork {
  const network = dryVentNetwork();
  const junction = { x: 20, y: riseAfterChain ? 18.25 : 22.25, z: 0 };
  const riseTop = network.ports.find((item) => item.id === "dry-rise.top")!;
  riseTop.point = junction;
  const terminal = network.ports.find((item) => item.id === "stack.terminal")!;
  const elbows = [
    {
      input: port("elbow-1.in", "elbow-1", "in", junction, { x: 1 / Math.sqrt(2), y: 1 / Math.sqrt(2), z: 0 }),
      output: port("elbow-1.out", "elbow-1", "out", junction, { x: 0, y: 0, z: 1 }),
    },
    {
      input: port("elbow-2.in", "elbow-2", "in", junction, { x: 0, y: 0, z: -1 }),
      output: port("elbow-2.out", "elbow-2", "out", junction, { x: 1, y: 0, z: 0 }),
    },
    {
      input: port("elbow-3.in", "elbow-3", "in", junction, { x: -1, y: 0, z: 0 }),
      output: port("elbow-3.out", "elbow-3", "out", junction, { x: 0, y: 1, z: 0 }),
    },
  ];
  const elbowFittings = elbows.map(({ input, output }, index): NetworkFitting => ({
    id: `elbow-${index + 1}`,
    type: "elbow",
    ports: [{ portId: input.id, role: "in" }, { portId: output.id, role: "out" }],
  }));
  network.ports.push(...elbows.flatMap(({ input, output }) => [input, output]));
  network.connections = network.connections.filter((connection) =>
    ![connection.aPortId, connection.bPortId].includes("dry-rise.top") &&
    ![connection.aPortId, connection.bPortId].includes("stack.terminal"));

  if (riseAfterChain) {
    const aboveRim = { x: junction.x, y: 24.25, z: junction.z };
    const from = port("dry-rise-after-chain.from", "dry-rise-after-chain", "from", junction, { x: 0, y: -1, z: 0 });
    const to = port("dry-rise-after-chain.to", "dry-rise-after-chain", "to", aboveRim, { x: 0, y: 1, z: 0 });
    network.ports.push(from, to);
    network.pipes.push({ id: "dry-rise-after-chain", fromPortId: from.id, toPortId: to.id, sizeIn: 1.5, service: "dry-vent" });
    terminal.point = aboveRim;
    terminal.axis = { x: 0, y: -1, z: 0 };
    network.connections.push({ aPortId: to.id, bPortId: terminal.id });
    alignPipeAxes(network, "dry-rise-after-chain");
  } else {
    terminal.point = junction;
    terminal.axis = { x: 0, y: -1, z: 0 };
    network.connections.push({ aPortId: elbows[2].output.id, bPortId: terminal.id });
  }

  network.connections.push(
    { aPortId: riseTop.id, bPortId: elbows[0].input.id },
    { aPortId: elbows[0].output.id, bPortId: elbows[1].input.id },
    { aPortId: elbows[1].output.id, bPortId: elbows[2].input.id },
  );
  if (riseAfterChain) {
    network.connections.push({ aPortId: elbows[2].output.id, bPortId: "dry-rise-after-chain.from" });
  }
  // Reverse order forces the propagation loop to revisit earlier fittings to
  // carry air from the dry-rise pipe through the entire chain.
  network.fittings.push(...elbowFittings.slice().reverse());
  alignPipeAxes(network, "dry-rise");
  return network;
}

function wetNetworkWithDisconnectedStack(): PortNetwork {
  const network = wetWyeNetwork();
  const base = port("isolated-stack.base", "isolated-stack-base", "air", { x: 48, y: 48, z: 0 }, { x: 0, y: 1, z: 0 });
  const from = port("isolated-stack-pipe.from", "isolated-stack-pipe", "from", { x: 48, y: 48, z: 0 }, { x: 0, y: -1, z: 0 });
  const to = port("isolated-stack-pipe.to", "isolated-stack-pipe", "to", { x: 48, y: 60, z: 0 }, { x: 0, y: 1, z: 0 });
  const terminal = port("isolated-stack.terminal", "isolated-stack-terminal", "air", to.point, { x: 0, y: -1, z: 0 });
  network.ports.push(base, from, to, terminal);
  network.pipes.push({ id: "isolated-stack-pipe", fromPortId: from.id, toPortId: to.id, sizeIn: 1.5, service: "dry-vent" });
  network.connections.push(
    { aPortId: base.id, bPortId: from.id },
    { aPortId: to.id, bPortId: terminal.id },
  );
  network.terminals.airPortId = terminal.id;
  alignPipeAxes(network, "isolated-stack-pipe");
  return network;
}

function wetWyeNetwork(): PortNetwork {
  const branchAxis = { x: -Math.SQRT1_2, y: 0, z: Math.SQRT1_2 };
  const runInAxis = { x: -1, y: 0, z: 0 };
  const runOutAxis = { x: 1, y: 0, z: 0 };
  const lavY = 10.1;
  const junctionY = 9.833333333333334;
  const washerY = junctionY + 1 / 12;
  const washerPoint = { x: 11.5 + branchAxis.x * 4, y: washerY, z: 0.5 + branchAxis.z * 4 };
  const ports = [
    port("lav.out", "lav", "drain", { x: 0, y: lavY, z: 0 }, { x: 1, y: 0, z: 0 }),
    port("lav-pipe.in", "lav-pipe", "from", { x: 0, y: lavY, z: 0 }, { x: -1, y: 0, z: 0 }),
    port("lav-pipe.wye", "lav-pipe", "to", { x: 10, y: junctionY, z: 0.5 }, { x: 1, y: 0, z: 0 }),
    port("washer.out", "washer", "drain", washerPoint, { x: -branchAxis.x, y: 0, z: -branchAxis.z }),
    port("washer-pipe.in", "washer-pipe", "from", washerPoint, branchAxis),
    port("washer-pipe.wye", "washer-pipe", "to", { x: 11.5, y: junctionY, z: 0.5 }, { x: -branchAxis.x, y: 0, z: -branchAxis.z }),
    port("wye.run-in", "wye", "run-in", { x: 10, y: junctionY, z: 0.5 }, runInAxis),
    port("wye.run-out", "wye", "run-out", { x: 12, y: 9.75, z: 0.5 }, runOutAxis),
    port("wye.branch", "wye", "branch-in", { x: 11.5, y: junctionY, z: 0.5 }, branchAxis),
    port("wet-main.in", "wet-main", "from", { x: 12, y: 9.75, z: 0.5 }, { x: -1, y: 0, z: 0 }),
    port("wet-main.out", "wet-main", "to", { x: 24, y: 9.5, z: 0.5 }, { x: 1, y: 0, z: 0 }),
    port("main.terminal", "main-terminal", "both", { x: 24, y: 9.5, z: 0.5 }, { x: -1, y: 0, z: 0 }),
  ];
  const fittings: NetworkFitting[] = [{
    id: "wye",
    type: "wye",
    ports: [
      { portId: "wye.run-in", role: "run-in" },
      { portId: "wye.run-out", role: "run-out" },
      { portId: "wye.branch", role: "branch-in" },
    ],
  }];
  const pipes: NetworkPipe[] = [
    { id: "lav-pipe", fromPortId: "lav-pipe.in", toPortId: "lav-pipe.wye", sizeIn: 2, service: "drain", drainFlow: ["lav-pipe.in", "lav-pipe.wye"] },
    { id: "washer-pipe", fromPortId: "washer-pipe.in", toPortId: "washer-pipe.wye", sizeIn: 2, service: "drain", drainFlow: ["washer-pipe.in", "washer-pipe.wye"] },
    { id: "wet-main", fromPortId: "wet-main.in", toPortId: "wet-main.out", sizeIn: 2, service: "wet-vent", drainFlow: ["wet-main.in", "wet-main.out"] },
  ];
  return {
    ports,
    pipes,
    fittings,
    connections: [
      { aPortId: "lav.out", bPortId: "lav-pipe.in" },
      { aPortId: "lav-pipe.wye", bPortId: "wye.run-in" },
      { aPortId: "washer.out", bPortId: "washer-pipe.in" },
      { aPortId: "washer-pipe.wye", bPortId: "wye.branch" },
      { aPortId: "wye.run-out", bPortId: "wet-main.in" },
      { aPortId: "wet-main.out", bPortId: "main.terminal" },
    ],
    fixtures: [
      { id: "lav", type: "lavatory", kind: "other", drainPortId: "lav.out", airPortId: "wye.run-in", ventMode: "wet", floodRimElevationIn: 40 },
      { id: "washer", type: "clothes washer", kind: "clothes-washer", drainPortId: "washer.out", airPortId: "wye.branch", ventMode: "wet", floodRimElevationIn: 40 },
    ],
    terminals: { drainPortId: "main.terminal", airPortId: "main.terminal" },
  };
}

function wetWyeWithElbowNetwork(): PortNetwork {
  const network = wetWyeNetwork();
  const junction = { x: 12, y: 9.75, z: 0.5 };
  const wetIn = network.ports.find((item) => item.id === "wet-main.in")!;
  wetIn.point = junction;
  const wetOut = network.ports.find((item) => item.id === "wet-main.out")!;
  wetOut.point = { x: 24, y: 9.5, z: 0.5 };
  const terminal = network.ports.find((item) => item.id === "main.terminal")!;
  terminal.point = { ...wetOut.point };
  terminal.axis = { x: -1, y: 0, z: 0 };
  const elbowPorts = [
    [port("wet-elbow-1.in", "wet-elbow-1", "in", junction, { x: -1, y: 0, z: 0 }), port("wet-elbow-1.out", "wet-elbow-1", "out", junction, { x: 0, y: 0, z: 1 })],
    [port("wet-elbow-2.in", "wet-elbow-2", "in", junction, { x: 0, y: 0, z: -1 }), port("wet-elbow-2.out", "wet-elbow-2", "out", junction, { x: 0, y: 1, z: 0 })],
    [port("wet-elbow-3.in", "wet-elbow-3", "in", junction, { x: 0, y: -1, z: 0 }), port("wet-elbow-3.out", "wet-elbow-3", "out", junction, { x: 1, y: 0, z: 0 })],
  ];
  network.ports.push(...elbowPorts.flat());
  const elbows = elbowPorts.map(([input, output], index): NetworkFitting => ({
    id: `wet-elbow-${index + 1}`,
    type: "elbow",
    ports: [{ portId: input.id, role: "in" }, { portId: output.id, role: "out" }],
  }));
  const wye = network.fittings[0];
  network.fittings = [...elbows, wye];
  network.connections = network.connections.filter((connection) =>
    ![connection.aPortId, connection.bPortId].includes("wet-main.in"));
  network.connections.push(
    { aPortId: "wye.run-out", bPortId: "wet-elbow-1.in" },
    { aPortId: "wet-elbow-1.out", bPortId: "wet-elbow-2.in" },
    { aPortId: "wet-elbow-2.out", bPortId: "wet-elbow-3.in" },
    { aPortId: "wet-elbow-3.out", bPortId: "wet-main.in" },
  );
  alignPipeAxes(network, "wet-main");
  return network;
}

function wetNetworkWithDownstreamWye(): PortNetwork {
  const network = wetWyeNetwork();
  const toilet = network.fixtures.find((fixture) => fixture.id === "washer")!;
  toilet.id = "toilet";
  toilet.type = "water closet";
  toilet.kind = "other";

  const runIn = port("wye-2.run-in", "wye-2", "run-in", { x: 24, y: 9.5, z: 0.5 }, { x: -1, y: 0, z: 0 });
  const runOut = port("wye-2.run-out", "wye-2", "run-out", { x: 36, y: 9.25, z: 0.5 }, { x: 1, y: 0, z: 0 });
  const branch = port("wye-2.branch", "wye-2", "branch-in", { x: 32, y: 9.5, z: 4.5 }, { x: -Math.SQRT1_2, y: 0, z: Math.SQRT1_2 });
  const outlet = port("shower.out", "shower", "drain", { x: 28, y: 9.75, z: 8.5 }, { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 });
  const showerFrom = port("shower-pipe.from", "shower-pipe", "from", outlet.point, { x: -Math.SQRT1_2, y: 0, z: Math.SQRT1_2 });
  const showerTo = port("shower-pipe.to", "shower-pipe", "to", branch.point, { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 });
  const afterFrom = port("after-wye.from", "after-wye", "from", runOut.point, { x: -1, y: 0, z: 0 });
  const terminal = network.ports.find((item) => item.id === "main.terminal")!;
  terminal.point = { x: 48, y: 9, z: 0.5 };
  terminal.axis = { x: -1, y: 0, z: 0 };
  const afterTo = port("after-wye.to", "after-wye", "to", terminal.point, { x: 1, y: 0, z: 0 });
  network.ports.push(runIn, runOut, branch, outlet, showerFrom, showerTo, afterFrom, afterTo);
  network.fittings.push({ id: "wye-2", type: "wye", ports: [
    { portId: runIn.id, role: "run-in" },
    { portId: runOut.id, role: "run-out" },
    { portId: branch.id, role: "branch-in" },
  ] });
  network.pipes.push(
    { id: "shower-pipe", fromPortId: showerFrom.id, toPortId: showerTo.id, sizeIn: 2, service: "drain", drainFlow: [showerFrom.id, showerTo.id] },
    { id: "after-wye", fromPortId: afterFrom.id, toPortId: afterTo.id, sizeIn: 3, service: "drain", drainFlow: [afterFrom.id, afterTo.id] },
  );
  network.connections = network.connections.filter((connection) =>
    ![connection.aPortId, connection.bPortId].includes("wet-main.out"));
  network.connections.push(
    { aPortId: "wet-main.out", bPortId: runIn.id },
    { aPortId: runOut.id, bPortId: afterFrom.id },
    { aPortId: afterTo.id, bPortId: terminal.id },
    { aPortId: outlet.id, bPortId: showerFrom.id },
    { aPortId: showerTo.id, bPortId: branch.id },
  );
  network.fixtures.push({
    id: "shower",
    type: "shower",
    kind: "other",
    drainPortId: outlet.id,
    airPortId: terminal.id,
    ventMode: "wet",
    floodRimElevationIn: 40,
  });
  alignPipeAxes(network, "wet-main");
  alignPipeAxes(network, "shower-pipe");
  alignPipeAxes(network, "after-wye");
  return network;
}

function wetNetworkWithWasherJoiningAtTerminal(): PortNetwork {
  const network = wetNetworkWithDownstreamWye();
  const removedPipe = network.pipes.find((pipe) => pipe.id === "after-wye")!;
  const removedPortIds = new Set([removedPipe.fromPortId, removedPipe.toPortId]);
  network.pipes = network.pipes.filter((pipe) => pipe.id !== removedPipe.id);
  network.ports = network.ports.filter((item) => !removedPortIds.has(item.id));
  network.connections = network.connections.filter((connection) =>
    !removedPortIds.has(connection.aPortId) && !removedPortIds.has(connection.bPortId));
  const runOut = network.ports.find((item) => item.id === "wye-2.run-out")!;
  const terminal = network.ports.find((item) => item.id === network.terminals.drainPortId)!;
  terminal.point = { ...runOut.point };
  terminal.axis = { x: -1, y: 0, z: 0 };
  network.connections.push({ aPortId: runOut.id, bPortId: terminal.id });
  const washer = network.fixtures.find((fixture) => fixture.id === "shower")!;
  washer.type = "washing machine";
  washer.kind = "clothes-washer";
  return network;
}

describe("lane3 independent port-network checker", () => {
  it("requires a declared structural opening for each pipe penetration and cross-checks the independent checker", () => {
    const network = dryVentNetwork();
    const missingOpeningSite = crossingSite();
    const missingOpening = checkPortNetwork(network, missingOpeningSite);
    expect(missingOpening.violations.some((finding) => finding.rule === "framing collision")).toBe(true);
    expect(independentFramingCheck(network, missingOpeningSite).violations.length).toBeGreaterThan(0);

    network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [
      { memberId: "member-1", openingId: "opening-1" },
    ];
    const validSite = crossingSite();
    expect(checkPortNetwork(network, validSite).violations).toEqual([]);
    expect(independentFramingCheck(network, validSite).violations).toEqual([]);
  });

  it("rejects openings that are undersized or off the pipe centerline", () => {
    const network = dryVentNetwork();
    network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [
      { memberId: "member-1", openingId: "opening-1" },
    ];
    const undersized = checkPortNetwork(network, crossingSite("stud", { diameterIn: 2.25 }));
    expect(undersized.violations.some((finding) => finding.rule === "opening too small")).toBe(true);
    expect(independentFramingCheck(network, crossingSite("stud", { diameterIn: 2.25 })).violations.length).toBeGreaterThan(0);

    const offsetCenter = checkPortNetwork(network, crossingSite("stud", { center: { x: 6, y: 10.25, z: 0.5 } }));
    expect(offsetCenter.violations.some((finding) => finding.rule === "hole center mismatch")).toBe(true);
    expect(independentFramingCheck(network, crossingSite("stud", { center: { x: 6, y: 10.25, z: 0.5 } })).violations.length).toBeGreaterThan(0);
  });

  it("accepts a proposed stud bore only when a priced Tier 1 change and permission are present", () => {
    const network = dryVentNetwork();
    network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [
      { memberId: "member-1", openingId: "proposed-1" },
    ];
    network.proposedOpenings = [{
      id: "proposed-1", memberId: "member-1", memberKind: "stud", memberIndex: 1,
      center: { x: 6, y: 10.25, z: 0 }, diameterIn: 2.5, axis: "x", status: "proposed",
    }];
    network.modifications = [{ id: "mod-1", kind: "stud-bore", tier: 1, amountIn: 2.5,
      cost: 16, memberId: "member-1", openingId: "proposed-1" }];
    const site = crossingSite("stud");
    site.openings = [];
    const accepted = checkPortNetwork(network, site);
    expect(accepted.violations).toEqual([]);
    expect(accepted.warnings.some((finding) => finding.rule === "physical modification" && finding.measured === 16)).toBe(true);

    site.constraints.allowStudPenetrations = false;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "proposed opening not allowed")).toBe(true);
    site.constraints.allowStudPenetrations = true;
    network.modifications = [];
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "proposed opening not allowed")).toBe(true);
  });

  it("accepts a priced Tier 1 subfloor opening for a floor-outlet dry rise only", () => {
    const network = dryVentNetwork();
    const rise = network.pipes.find((item) => item.id === "dry-rise")!;
    rise.id = "dry-rise.lav";
    rise.penetrations = [{ memberId: "subfloor-1", openingId: "dry-rise-opening" }];
    network.proposedOpenings = [{ id: "dry-rise-opening", memberId: "subfloor-1", memberKind: "subfloor",
      memberIndex: 1, center: { x: 12, y: 20, z: 0 }, diameterIn: 2, axis: "y", status: "proposed" }];
    network.modifications = [{ id: "dry-rise-mod", kind: "subfloor-bore", tier: 1, amountIn: 2, cost: 8,
      memberId: "subfloor-1", openingId: "dry-rise-opening" }];
    for (const item of network.ports.filter((candidate) => candidate.componentId === "dry-rise")) item.componentId = "dry-rise.lav";
    const site = crossingSite("stud");
    site.fixtureOutlets.lav = "floor";
    site.members = [{ id: "subfloor-1", kind: "subfloor", label: "subfloor", engineered: false, bearing: false,
      depthIn: 0.75, thicknessIn: 0.75, box: { min: { x: 11, y: 19.5, z: -1 }, max: { x: 13, y: 20.5, z: 1 } } }];
    site.openings = [];
    const accepted = checkPortNetwork(network, site);
    expect(accepted.violations.some((finding) => finding.rule === "proposed opening not allowed")).toBe(false);

    site.fixtureOutlets.lav = "floor";
    const alteredRise = network.pipes.find((item) => item.id === "dry-rise.lav")!;
    alteredRise.id = "unrelated-pipe";
    for (const item of network.ports.filter((candidate) => candidate.componentId === "dry-rise.lav")) {
      item.componentId = "unrelated-pipe";
    }
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "proposed opening not allowed"))
      .toBe(true);
  });

  it("checks a vanity outlet move against its declared allowance and priced endpoints", () => {
    const network = dryVentNetwork();
    const fixture = network.fixtures[0];
    fixture.flexIn = 3;
    fixture.originalDrainPoint = { x: 0, y: 10.5, z: 0 };
    for (const portId of ["lav.out", "lav-drain.from"]) {
      network.ports.find((item) => item.id === portId)!.point.x = 2;
    }
    network.modifications = [{ id: "move-vanity", kind: "move-outlet", tier: 1, amountIn: 2, cost: 450,
      fixtureId: "lav", from: { x: 0, y: 10.5, z: 0 }, to: { x: 2, y: 10.5, z: 0 } }];
    const site = crossingSite("stud");
    site.members = [];
    site.openings = [];
    site.fixtureOutletPoints = { lav: { x: 0, y: 10.5, z: 0 } };
    site.fixtureFlexIn = { lav: 3 };
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "outlet movement")).toBe(false);

    network.modifications[0].amountIn = 4;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "outlet movement")).toBe(true);
    network.modifications[0].amountIn = 2;
    fixture.originalDrainPoint = { x: -1, y: 10.5, z: 0 };
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "outlet movement")).toBe(true);
  });

  it("checks physical stud-sister geometry and the bore through both members", () => {
    const site = crossingSite("stud");
    site.wallAlong = "x";
    const stud = site.members[0];
    stud.depthIn = 3.5;
    stud.box.min.z = -1.75;
    stud.box.max.z = 1.75;
    site.members.push({ id: "plate-bottom", kind: "plate", label: "Bottom plate",
      box: { min: { x: 0, y: 4.5, z: -1.75 }, max: { x: 10, y: 5, z: 1.75 } },
      engineered: false, bearing: false, depthIn: 1.5, thicknessIn: 1.5 });
    const network = dryVentNetwork();
    const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
    const sisterId = "member-1:sister:positive";
    const openingId = "sister-bore";
    const sisterOpeningId = "sister-bore:sister";
    const center = { x: 6, y: 10.25, z: 0 };
    pipe.penetrations = [{ memberId: "member-1", openingId }, { memberId: sisterId, openingId: sisterOpeningId }];
    network.proposedOpenings = [
      { id: openingId, memberId: "member-1", memberKind: "stud", memberIndex: 1, center,
        diameterIn: 2.5, axis: "x", status: "proposed" },
      { id: sisterOpeningId, memberId: sisterId, memberKind: "stud", memberIndex: 1,
        center: { ...center, x: 7, y: 10.5 - 0.5 * 7 / 12 }, diameterIn: 2.5, axis: "x", status: "proposed" },
    ];
    network.modifications = [{ id: "sister-mod", kind: "stud-sister", tier: 1, amountIn: 1.5,
      cost: 20, memberId: "member-1", sisterSide: 1, openingId, openingIds: [openingId, sisterOpeningId] }];
    expect(checkPortNetwork(network, site).violations).toEqual([]);

    const bearingSite = { ...site, members: site.members.map((member) => member.id === "member-1"
      ? { ...member, bearing: true } : member) };
    expect(checkPortNetwork(network, bearingSite).violations.some((finding) => finding.rule === "stud sister geometry")).toBe(true);

    const misaligned = network.proposedOpenings![1];
    misaligned.center.y += 0.2;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "stud sister paired bore")).toBe(true);
    misaligned.center.y -= 0.2;

    const sisterPenetration = pipe.penetrations[1];
    pipe.penetrations = [pipe.penetrations[0]];
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "stud sister paired bore")).toBe(true);
    pipe.penetrations = [pipe.penetrations[0], sisterPenetration];

    network.modifications![0].openingIds = [openingId];
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "stud sister paired bore")).toBe(true);
    network.modifications![0].openingIds = [openingId, sisterOpeningId];

    const shortWall = { ...site, members: site.members.map((member) => member.id === "plate-bottom"
      ? { ...member, box: { ...member.box, max: { ...member.box.max, x: 7.5 } } } : member) };
    expect(checkPortNetwork(network, shortWall).violations.some((finding) => finding.rule === "stud sister wall bounds")).toBe(true);

    const crowdedWall = { ...site, members: [...site.members, { id: "stud-neighbor", kind: "stud" as const,
      label: "Neighbor stud", box: { min: { x: 7.5, y: 5, z: -1.75 }, max: { x: 8, y: 15, z: 1.75 } },
      engineered: false, bearing: false, depthIn: 3.5, thicknessIn: 1.5 }] };
    expect(checkPortNetwork(network, crowdedWall).violations.some((finding) => finding.rule === "stud sister overlap")).toBe(true);

    pipe.penetrations = [];
    network.proposedOpenings = [];
    const collision = checkPortNetwork(network, site);
    expect(collision.violations.some((finding) => finding.rule === "framing collision" &&
      finding.objectId?.includes("member-1:sister:positive"))).toBe(true);
  });

  it("accepts an off-center joist-hole enlargement only when it contains the original and meets exact limits", () => {
    const network = dryVentNetwork();
    const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
    pipe.penetrations = [{ memberId: "member-1", openingId: "enlarged-hole" }];
    const site = crossingSite("joist");
    const member = site.members[0];
    member.depthIn = 9.25;
    member.box.min.y = 5.625;
    member.box.max.y = 14.875;
    const original = site.openings[0];
    original.center = { x: 6, y: 10.25, z: 0 };
    const diameterIn = member.depthIn / 3;
    const shift = (diameterIn - original.diameterIn) / 2;
    const proposalId = "enlarged-hole";
    network.proposedOpenings = [{ ...original, id: proposalId, status: "proposed",
      center: { ...original.center, y: original.center.y + shift }, diameterIn }];
    network.modifications = [{ id: "enlarge-mod", kind: "enlarge-hole", tier: 1, amountIn: diameterIn - original.diameterIn,
      cost: 12, memberId: member.id, openingId: proposalId, replacesOpeningId: original.id }];
    expect(checkPortNetwork(network, site).violations).toEqual([]);

    network.proposedOpenings[0].center.y += 0.01;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "hole enlargement containment")).toBe(true);
    network.proposedOpenings[0].center.y = original.center.y + shift;
    network.proposedOpenings[0].diameterIn += 0.01;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "joist hole diameter")).toBe(true);

    network.proposedOpenings[0].diameterIn = diameterIn;
    network.proposedOpenings[0].center = { ...original.center, y: original.center.y + Math.sqrt(shift * shift - 0.2 * 0.2), z: 0.2 };
    member.box.max.z = 1.5;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "joist hole horizontal bounds")).toBe(true);
  });

  it("allows a depth/3 exceedance only as a labeled metal-bracket alternative", () => {
    const network = dryVentNetwork();
    const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
    pipe.penetrations = [{ memberId: "member-1", openingId: "bracketed-hole" }];
    const site = crossingSite("joist");
    const member = site.members[0];
    member.depthIn = 9.25;
    member.box.min.y = 5.625;
    member.box.max.y = 14.875;
    network.proposedOpenings = [{ ...site.openings[0], id: "bracketed-hole", status: "proposed", diameterIn: 3.2 }];
    network.modifications = [{ id: "metal-bracket", kind: "bracketed-enlarge-hole", tier: 1, amountIn: 0.7,
      cost: 25, memberId: member.id, openingId: "bracketed-hole", replacesOpeningId: site.openings[0].id,
      yellowLabel: "metal-bracket" }];
    const checked = checkPortNetwork(network, site);
    expect(checked.violations).toEqual([]);
    expect(checked.needsReview.some((finding) => finding.rule === "yellow metal-bracket hole")).toBe(true);

    network.modifications[0].kind = "enlarge-hole";
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "joist hole diameter")).toBe(true);
  });

  it("checks the 3.5-inch yellow wall-bump-out allowance", () => {
    const network = dryVentNetwork();
    const site = { ...crossingSite(), members: [],
      constraints: { ...crossingSite().constraints, allowBumpOut: true } };
    network.modifications = [{ id: "wall-chase", kind: "bump-out", tier: 1, amountIn: 3.5, cost: 30,
      from: { x: 0, y: 0, z: -1.75 }, to: { x: 40, y: 40, z: 7 }, yellowLabel: "wall-bump-out" }];
    const checked = checkPortNetwork(network, site);
    expect(checked.violations).toEqual([]);
    expect(checked.needsReview.some((finding) => finding.rule === "yellow wall bump-out")).toBe(true);
    network.modifications[0].amountIn = 3.51;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "bump-out geometry")).toBe(true);
  });

  it("accepts a priced existing-hole relocation within joist edge limits and rejects an out-of-bounds move", () => {
    const network = dryVentNetwork();
    const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
    pipe.penetrations = [{ memberId: "member-1", openingId: "moved-hole" }];
    const site = crossingSite("joist");
    const member = site.members[0];
    member.depthIn = 9.25;
    member.box.min.y = 5.75;
    member.box.max.y = 15;
    site.openings[0].center = { x: 6, y: 10.5, z: 0 };
    const moved = { ...site.openings[0], id: "moved-hole", center: { x: 6, y: 10.25, z: 0 }, status: "proposed" as const };
    network.proposedOpenings = [moved];
    network.modifications = [{ id: "move-hole-mod", kind: "move-hole", tier: 1, amountIn: 0.25,
      cost: 3, memberId: member.id, openingId: moved.id, replacesOpeningId: site.openings[0].id,
      from: { ...site.openings[0].center }, to: { ...moved.center } }];
    expect(checkPortNetwork(network, site).violations).toEqual([]);

    moved.center.y = 12;
    network.modifications![0].to = { ...moved.center };
    network.modifications![0].amountIn = 1.5;
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "joist hole edge distance")).toBe(true);
  });

  it("reports malformed site sidecars without throwing", () => {
    const network = dryVentNetwork();
    const site = crossingSite();
    site.openings.push(null as unknown as Lane3Opening);
    expect(() => checkPortNetwork(network, site)).not.toThrow();
    expect(checkPortNetwork(network, site).violations.some((finding) => finding.rule === "site framing data")).toBe(true);
  });

  it("checks joist bore diameter, edge distance, and separation from existing holes", () => {
    const network = dryVentNetwork();
    network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [
      { memberId: "member-1", openingId: "opening-1" },
    ];
    expect(checkPortNetwork(network, crossingSite("joist", { diameterIn: 4 })).violations
      .some((finding) => finding.rule === "joist hole diameter")).toBe(true);

    const nearEdge = crossingSite("joist");
    nearEdge.members[0].box.min.y = 9.25;
    nearEdge.members[0].box.max.y = 19.25;
    network.pipes.find((item) => item.id === "lav-drain")!.penetrations = [
      { memberId: "member-1", openingId: "opening-1" },
    ];
    expect(checkPortNetwork(network, nearEdge).violations.some((finding) => finding.rule === "joist hole edge distance")).toBe(true);

    const closePair = crossingSite("joist");
    closePair.openings.push({ ...closePair.openings[0], id: "opening-2", center: { x: 6, y: 10.25, z: 3 } });
    expect(checkPortNetwork(network, closePair).violations.some((finding) => finding.rule === "joist hole separation")).toBe(true);
  });

  it("derives dry vents only in the air graph and accepts an exact 45-degree rise above the flood rim", () => {
    const report = checkPortNetwork(dryVentNetwork());
    expect(report.violations).toEqual([]);
    expect(report.status).toBe("screened");
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility")).toBe(false);
    expect(report.graphs.drain.some(([a, b]) => a.includes("dry-rise") || b.includes("dry-rise"))).toBe(false);
    expect(report.graphs.air.some(([a, b]) => a.includes("dry-rise") || b.includes("dry-rise"))).toBe(true);
    expect(report.warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(false);
  });

  it("adds an explicitly declared 2-inch drain as supplemental air without changing its drain service", () => {
    const network = dryVentNetwork();
    network.supplementalVentPipeIds = ["lav-drain"];
    const report = checkPortNetwork(network);
    expect(network.pipes.find((pipe) => pipe.id === "lav-drain")?.service).toBe("drain");
    expect(report.violations).toEqual([]);
    expect(report.graphs.air).toContainEqual(["lav-drain.from", "tee.in"]);
    expect(report.status).toBe("screened");
  });

  it("rejects supplemental air declarations for undersized or non-drain pipes", () => {
    const undersized = dryVentNetwork();
    undersized.pipes.find((pipe) => pipe.id === "lav-drain")!.sizeIn = 1.5;
    undersized.supplementalVentPipeIds = ["lav-drain"];
    expect(checkPortNetwork(undersized).violations.some((finding) => finding.rule === "supplemental vent pipe")).toBe(true);

    const wrongService = dryVentNetwork();
    wrongService.pipes.find((pipe) => pipe.id === "lav-drain")!.service = "dry-vent";
    wrongService.pipes.find((pipe) => pipe.id === "lav-drain")!.drainFlow = undefined;
    wrongService.supplementalVentPipeIds = ["lav-drain"];
    expect(checkPortNetwork(wrongService).violations.some((finding) => finding.rule === "supplemental vent pipe")).toBe(true);
  });

  it("keeps an explicitly yellow 30-degree dry vent as needs-review and rejects sub-30-degree or unlabelled routes", () => {
    const makeShallow = (angleDegrees: number, yellow: boolean): PortNetwork => {
      const network = dryVentNetwork();
      const start = network.ports.find((item) => item.id === "tee.vent")!;
      const oldTop = network.ports.find((item) => item.id === "dry-rise.top")!;
      const rise = network.pipes.find((pipe) => pipe.id === "dry-rise")!;
      const angle = angleDegrees * Math.PI / 180;
      const nearRim = { x: start.point.x + 14.75 / Math.tan(angle), y: 25, z: start.point.z };
      oldTop.point = nearRim;
      const direction = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
      start.axis = direction;
      network.ports.find((item) => item.id === "dry-rise.bottom")!.axis = { x: -direction.x, y: -direction.y, z: 0 };
      oldTop.axis = direction;
      const stack = network.ports.find((item) => item.id === "stack.terminal")!;
      const final = { ...nearRim, y: 30 };
      stack.point = final;
      stack.axis = { x: 0, y: -1, z: 0 };
      const elbowId = "yellow-test-elbow";
      const upperId = "dry-rise.upper";
      const elbowIn = port(`${elbowId}.in`, elbowId, "in", nearRim, { x: -direction.x, y: -direction.y, z: 0 });
      const elbowOut = port(`${elbowId}.out`, elbowId, "out", nearRim, { x: 0, y: 1, z: 0 });
      const upperFrom = port(`${upperId}.from`, upperId, "from", nearRim, { x: 0, y: -1, z: 0 });
      const upperTo = port(`${upperId}.to`, upperId, "to", final, { x: 0, y: 1, z: 0 });
      network.ports.push(elbowIn, elbowOut, upperFrom, upperTo);
      network.fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      network.pipes.push({ id: upperId, fromPortId: upperFrom.id, toPortId: upperTo.id, sizeIn: 1.5, service: "dry-vent" });
      network.connections = network.connections.filter((connection) =>
        ![connection.aPortId, connection.bPortId].includes(oldTop.id));
      network.connections.push({ aPortId: oldTop.id, bPortId: elbowIn.id },
        { aPortId: elbowOut.id, bPortId: upperFrom.id }, { aPortId: upperTo.id, bPortId: stack.id });
      if (yellow) network.yellowVentPipeIds = [rise.id];
      return network;
    };
    const yellow = checkPortNetwork(makeShallow(30, true));
    expect(yellow.violations.filter((finding) => finding.rule === "UPC 905 dry vent rise")).toEqual([]);
    expect(yellow.needsReview.some((finding) => finding.rule === "yellow dry vent angle")).toBe(true);
    expect(yellow.violations.some((finding) => finding.rule === "unresolved hub geometry")).toBe(true);
    expect(yellow.status).toBe("rejected");

    const tooShallow = checkPortNetwork(makeShallow(29, true));
    expect(tooShallow.violations.some((finding) => finding.rule === "UPC 905 dry vent rise")).toBe(true);
    const unlabelled = checkPortNetwork(makeShallow(30, false));
    expect(unlabelled.violations.some((finding) => finding.rule === "UPC 905 dry vent rise")).toBe(true);
  });

  it("permits a diagonal subfloor opening only for a declared yellow dry vent and still checks its opening center", () => {
    const network = dryVentNetwork();
    const start = network.ports.find((item) => item.id === "tee.vent")!;
    const firstTop = network.ports.find((item) => item.id === "dry-rise.top")!;
    const rise = network.pipes.find((pipe) => pipe.id === "dry-rise")!;
    const angle = Math.PI / 6;
    firstTop.point = { x: start.point.x + 14.75 / Math.tan(angle), y: 25, z: start.point.z };
    const direction = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
    start.axis = direction;
    network.ports.find((item) => item.id === "dry-rise.bottom")!.axis = { x: -direction.x, y: -direction.y, z: 0 };
    firstTop.axis = direction;
    const stack = network.ports.find((item) => item.id === "stack.terminal")!;
    stack.point = { ...firstTop.point, y: 30 };
    stack.axis = { x: 0, y: -1, z: 0 };
    const elbowId = "subfloor-test-elbow";
    const upperId = "dry-rise.upper";
    const elbowIn = port(`${elbowId}.in`, elbowId, "in", firstTop.point, { x: -direction.x, y: -direction.y, z: 0 });
    const elbowOut = port(`${elbowId}.out`, elbowId, "out", firstTop.point, { x: 0, y: 1, z: 0 });
    const upperFrom = port(`${upperId}.from`, upperId, "from", firstTop.point, { x: 0, y: -1, z: 0 });
    const upperTo = port(`${upperId}.to`, upperId, "to", stack.point, { x: 0, y: 1, z: 0 });
    network.ports.push(elbowIn, elbowOut, upperFrom, upperTo);
    network.fittings.push({ id: elbowId, type: "elbow", ports: [
      { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
    ] });
    network.pipes.push({ id: upperId, fromPortId: upperFrom.id, toPortId: upperTo.id, sizeIn: 1.5, service: "dry-vent" });
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes(firstTop.id));
    network.connections.push({ aPortId: firstTop.id, bPortId: elbowIn.id },
      { aPortId: elbowOut.id, bPortId: upperFrom.id }, { aPortId: upperTo.id, bPortId: stack.id });
    network.yellowVentPipeIds = [rise.id];
    const crossingY = 15;
    const crossingX = start.point.x + (crossingY - start.point.y) / direction.y * direction.x;
    const site: Lane3Site = { members: [{ id: "subfloor", kind: "subfloor", label: "subfloor",
      box: { min: { x: 0, y: 14.5, z: -10 }, max: { x: 100, y: 15.5, z: 10 } },
      engineered: false, bearing: false, depthIn: 1, thicknessIn: 1 }],
    openings: [
      { id: "yellow-diagonal-opening", memberId: "subfloor", memberKind: "subfloor", memberIndex: 1,
        center: { x: crossingX, y: crossingY, z: 0 }, diameterIn: 3, axis: "y", status: "existing" },
    ], fixtureOutlets: { lav: "floor" }, washerBoxes: [], constraints: { allowJoistPenetrations: false,
      allowStudPenetrations: true, allowSixteenthBends: false, allowBumpOut: false, minHoleClearanceAbovePlateIn: 2 },
    pipeClearanceIn: 0, holeClearanceIn: 0 };
    rise.penetrations = [{ memberId: "subfloor", openingId: "yellow-diagonal-opening" }];
    const checked = checkPortNetwork(network, site);
    expect(checked.violations.filter((finding) => finding.rule === "opening orientation")).toEqual([]);
    expect(checked.needsReview.some((finding) => finding.rule === "yellow subfloor vent opening")).toBe(true);
    expect(checked.violations.some((finding) => finding.rule === "unresolved hub geometry")).toBe(true);
    expect(checked.status, JSON.stringify(checked.violations)).toBe("rejected");

    const miscentered = structuredClone(network);
    const miscenteredSite = structuredClone(site);
    miscenteredSite.openings[0].center.x += 10;
    expect(checkPortNetwork(miscentered, miscenteredSite).violations.some((finding) => finding.rule === "hole center mismatch")).toBe(true);
  });

  it("checks joist-space dry vents at 45 degrees unless a below-rim run is tagged yellow at 30 degrees", () => {
    const makeRun = (angleDegrees: number, yellow: boolean): { network: PortNetwork; site: Lane3Site } => {
      const network = dryVentNetwork();
      const start = network.ports.find((item) => item.id === "dry-rise.bottom")!;
      const top = network.ports.find((item) => item.id === "dry-rise.top")!;
      const stack = network.ports.find((item) => item.id === "stack.terminal")!;
      const angle = angleDegrees * Math.PI / 180;
      const horizontal = 15.65 / Math.tan(angle);
      const direction = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
      top.point = { x: start.point.x + horizontal, y: 25.9, z: start.point.z };
      top.axis = direction;
      network.pipes.find((pipe) => pipe.id === "dry-rise")!.id = "joist-space-vent.lav";
      network.pipes.find((pipe) => pipe.id === "joist-space-vent.lav")!.toPortId = top.id;
      start.axis = direction;
      network.ports.find((item) => item.id === "dry-rise.bottom")!.axis = { x: -direction.x, y: -direction.y, z: 0 };
      network.ports.find((item) => item.id === "tee.vent")!.axis = direction;
      stack.point = top.point;
      stack.axis = { x: -direction.x, y: -direction.y, z: 0 };
      network.joistSpaceVentPipeIds = ["joist-space-vent.lav"];
      if (yellow) network.yellowVentPipeIds = ["joist-space-vent.lav"];
      const joist = (id: string, minZ: number): Lane3Site["members"][number] => ({ id, kind: "joist", label: id,
        box: { min: { x: 0, y: 0, z: minZ }, max: { x: 60, y: 40, z: minZ + 1 } },
        engineered: false, bearing: false, depthIn: 10, thicknessIn: 1 });
      return { network, site: { members: [joist("joist-a", -10), joist("joist-b", 9)], openings: [],
        fixtureOutlets: { lav: "floor" }, washerBoxes: [], constraints: { allowJoistPenetrations: false,
          allowStudPenetrations: true, allowSixteenthBends: false, allowBumpOut: false, minHoleClearanceAbovePlateIn: 2 },
        pipeClearanceIn: 0, holeClearanceIn: 0 } };
    };
    const strict = makeRun(45, false);
    expect(checkPortNetwork(strict.network, strict.site).violations.filter((finding) =>
      finding.rule === "joist-space vent run" || finding.rule === "UPC 905 dry vent rise")).toEqual([]);
    const yellow = makeRun(30, true);
    const yellowReport = checkPortNetwork(yellow.network, yellow.site);
    expect(yellowReport.violations.filter((finding) =>
      finding.rule === "joist-space vent run" || finding.rule === "UPC 905 dry vent rise")).toEqual([]);
    expect(yellowReport.needsReview.some((finding) => finding.rule === "yellow dry vent angle")).toBe(true);
    const unlabelled = makeRun(30, false);
    expect(checkPortNetwork(unlabelled.network, unlabelled.site).violations.some((finding) =>
      finding.rule === "joist-space vent run" || finding.rule === "UPC 905 dry vent rise")).toBe(true);
  });

  it("does not depend on the stored endpoint order of an undirected dry-vent pipe", () => {
    const network = dryVentNetwork();
    const rise = network.pipes.find((item) => item.id === "dry-rise")!;
    [rise.fromPortId, rise.toPortId] = [rise.toPortId, rise.fromPortId];
    const report = checkPortNetwork(network);
    expect(report.violations).toEqual([]);
  });

  it("rejects a dry-vent takeoff at or below the drain centerline", () => {
    const network = dryVentNetwork();
    network.ports.find((item) => item.id === "tee.vent")!.point.y = 9.9;
    network.ports.find((item) => item.id === "dry-rise.bottom")!.point.y = 9.9;
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent takeoff height")).toBe(true);
  });

  it("rejects a downward dry-vent segment for the slope rule itself", () => {
    const network = dryVentNetwork();
    const top = network.ports.find((item) => item.id === "dry-rise.top")!;
    const terminal = network.ports.find((item) => item.id === "stack.terminal")!;
    top.point = { x: 20, y: 8, z: 0 };
    terminal.point = { ...top.point };
    alignPipeAxes(network, "dry-rise");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise")).toBe(true);
  });

  it("rejects a takeoff exactly on the drain centerline", () => {
    const network = dryVentNetwork();
    network.ports.find((item) => item.id === "tee.vent")!.point.y = 10;
    network.ports.find((item) => item.id === "dry-rise.bottom")!.point.y = 10;
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent takeoff height")).toBe(true);
  });

  it("rejects a dry vent that does not rise at least 45 degrees until above the flood rim", () => {
    const network = dryVentNetwork();
    const top = network.ports.find((item) => item.id === "dry-rise.top")!;
    const terminal = network.ports.find((item) => item.id === "stack.terminal")!;
    top.point = { x: 30, y: 15, z: 0 };
    terminal.point = { ...top.point };
    alignPipeAxes(network, "dry-rise");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise")).toBe(true);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise to flood rim")).toBe(true);
  });

  it("requires the dry rise to finish strictly above, not at, the flood rim", () => {
    const network = dryVentNetwork();
    const top = network.ports.find((item) => item.id === "dry-rise.top")!;
    const terminal = network.ports.find((item) => item.id === "stack.terminal")!;
    top.point = { x: 31.75, y: 20, z: 0 };
    terminal.point = { ...top.point };
    alignPipeAxes(network, "dry-rise");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise to flood rim")).toBe(true);
  });

  it("rejects a flood rim below the fixture drain outlet", () => {
    const network = dryVentNetwork();
    network.fixtures[0].floodRimElevationIn = 10;
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "fixture flood rim")).toBe(true);
  });

  it("rejects a flood rim exactly at the fixture drain outlet", () => {
    const network = dryVentNetwork();
    network.fixtures[0].floodRimElevationIn = network.ports.find((item) => item.id === "lav.out")!.point.y;
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "fixture flood rim")).toBe(true);
  });

  it("screens a valid dry vent through three elbows with upward propagation to the flood rim", () => {
    const network = threeElbowDryVentNetwork();
    const report = checkPortNetwork(network);
    expect(report.status).toBe("screened");
    expect(report.violations.filter((finding) => finding.rule === "UPC 905 dry vent rise")).toEqual([]);
    expect(report.violations.filter((finding) => finding.rule === "UPC 905 dry vent rise to flood rim")).toEqual([]);
    expect(report.violations).toEqual([]);
    expect(report.graphs.drain).toHaveLength(3); // Dry-vent elbows stay out of the drain graph.
  });

  it("checks dry air and wet air paths in one mixed network with three directly joined elbows", () => {
    const network = mixedDirectElbowWetVentNetwork();
    const report = checkPortNetwork(network);
    expect(network.connections).toContainEqual({ aPortId: "elbow-1.out", bPortId: "elbow-2.in" });
    expect(network.connections).toContainEqual({ aPortId: "elbow-2.out", bPortId: "elbow-3.in" });
    expect(network.pipes.some((pipe) => pipe.fromPortId.startsWith("elbow-") || pipe.toPortId.startsWith("elbow-"))).toBe(false);
    expect(report.status).toBe("needs_review"); // The mixed wet path remains code-review only.
    expect(report.violations).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "second-fixture")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === "second-fixture")).toBe(false);
    expect(report.graphs.air).toContainEqual(["drain-wye.in", "drain-wye.branch"]);
    expect(report.violations.some((finding) => finding.rule === "air connectivity" && finding.objectId === "lav")).toBe(false);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise to flood rim" && finding.objectId === "lav")).toBe(false);
  });

  it("revisits reverse-ordered elbow passages to connect a dry vent to the stack", () => {
    const report = checkPortNetwork(reverseOrderedDirectElbowDryVentNetwork(false));
    expect(report.status).toBe("screened");
    expect(report.violations).toEqual([]);
    expect(report.graphs.air.some(([from, to]) => from.includes("elbow-3") || to.includes("elbow-3"))).toBe(true);
  });

  it("continues the dry vent rise after a three-elbow chain below the flood rim", () => {
    const network = reverseOrderedDirectElbowDryVentNetwork(true);
    const elbowPoints = network.fittings
      .filter((fitting) => fitting.id.startsWith("elbow-"))
      .flatMap((fitting) => fitting.ports.map((entry) => network.ports.find((item) => item.id === entry.portId)!.point.y));
    expect(new Set(elbowPoints)).toEqual(new Set([18.25]));
    expect(network.ports.find((item) => item.id === "dry-rise-after-chain.to")!.point.y).toBeGreaterThan(network.fixtures[0].floodRimElevationIn);
    expect(network.pipes.some((pipe) => pipe.fromPortId.startsWith("elbow-") || pipe.toPortId.startsWith("elbow-"))).toBe(false);
    expect(network.connections).toContainEqual({ aPortId: "elbow-1.out", bPortId: "elbow-2.in" });
    expect(network.connections).toContainEqual({ aPortId: "elbow-2.out", bPortId: "elbow-3.in" });
    const report = checkPortNetwork(network);
    expect(report.violations).toEqual([]);
    expect(report.status).toBe("screened");
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise to flood rim")).toBe(false);
  });

  it("rejects invalid elbow port axes on a multi-segment dry vent", () => {
    const network = threeElbowDryVentNetwork();
    const elbowIn = network.ports.find((item) => item.id === "elbow-1.in")!;
    const elbowOut = network.ports.find((item) => item.id === "elbow-1.out")!;
    elbowIn.axis = { x: -1, y: 0, z: 0 };
    const upstreamPipePort = network.ports.find((item) => item.id === "dry-rise.top")!;
    upstreamPipePort.axis = { x: 1, y: 0, z: 0 };
    elbowOut.axis = { x: -1, y: 0, z: 0 };
    network.ports.find((item) => item.id === "dry-rise-2.from")!.axis = { x: 1, y: 0, z: 0 };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "elbow port axes" && finding.objectId === "elbow-1")).toBe(true);
  });

  it("pins the elbow turn tolerance boundary", () => {
    const makeNetwork = (alignment: number) => {
      const network = threeElbowDryVentNetwork();
      const angle = Math.acos(alignment);
      network.ports.find((item) => item.id === "elbow-1.in")!.axis = { x: 1, y: 0, z: 0 };
      network.ports.find((item) => item.id === "elbow-1.out")!.axis = { x: alignment, y: Math.sin(angle), z: 0 };
      network.ports.find((item) => item.id === "dry-rise.top")!.axis = { x: -1, y: 0, z: 0 };
      network.ports.find((item) => item.id === "dry-rise-2.from")!.axis = { x: -alignment, y: -Math.sin(angle), z: 0 };
      return network;
    };
    expect(checkPortNetwork(makeNetwork(0.9899)).violations.some((finding) => finding.rule === "elbow port axes")).toBe(false);
    expect(checkPortNetwork(makeNetwork(0.9901)).violations.some((finding) => finding.rule === "elbow port axes")).toBe(true);
  });

  it("checks vent-takeoff drain alignment and upward vent-port orientation", () => {
    const misalignedDrain = dryVentNetwork();
    const radians = 20 * Math.PI / 180;
    misalignedDrain.ports.find((item) => item.id === "tee.in")!.axis = { x: -Math.cos(radians), y: Math.sin(radians), z: 0 };
    misalignedDrain.ports.find((item) => item.id === "lav-drain.tee")!.axis = { x: Math.cos(radians), y: -Math.sin(radians), z: 0 };
    expect(checkPortNetwork(misalignedDrain).violations.some((finding) => finding.rule === "vent takeoff drain axes")).toBe(true);

    const downVent = dryVentNetwork();
    downVent.ports.find((item) => item.id === "tee.vent")!.axis = { x: 0, y: -1, z: 0 };
    expect(checkPortNetwork(downVent).violations.some((finding) => finding.rule === "vent takeoff axis")).toBe(true);
    const shallowVent = dryVentNetwork();
    shallowVent.ports.find((item) => item.id === "tee.vent")!.axis = { x: Math.cos(Math.PI / 6), y: 0.5, z: 0 };
    expect(checkPortNetwork(shallowVent).violations.some((finding) => finding.rule === "vent takeoff axis")).toBe(true);
  });

  it("requires the wye run-in to line up with the run-out", () => {
    const network = wetWyeNetwork();
    const radians = 20 * Math.PI / 180;
    network.ports.find((item) => item.id === "wye.run-in")!.axis = { x: -Math.cos(radians), y: 0, z: Math.sin(radians) };
    network.ports.find((item) => item.id === "lav-pipe.wye")!.axis = { x: Math.cos(radians), y: 0, z: -Math.sin(radians) };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "wye run alignment")).toBe(true);
  });

  it("keeps a drain path continuous through a drain elbow", () => {
    const network = dryVentNetwork();
    const oldMain = network.pipes.find((item) => item.id === "main-drain")!;
    const startPort = network.ports.find((item) => item.id === oldMain.fromPortId)!;
    const endPort = network.ports.find((item) => item.id === oldMain.toPortId)!;
    const elbowIn = port("drain-elbow.in", "drain-elbow", "in", { x: 18, y: 9.875, z: 0 }, { x: -1, y: 0, z: 0 });
    const elbowOut = port("drain-elbow.out", "drain-elbow", "out", elbowIn.point, { x: 0, y: -1, z: 0 });
    const middle = port("main-b.from", "main-b", "from", elbowOut.point, { x: 0, y: 1, z: 0 });
    const newEnd = port("main-b.to", "main-b", "to", { x: 18, y: 9.5, z: 0 }, { x: 0, y: -1, z: 0 });
    const terminal = network.ports.find((item) => item.id === "main.terminal")!;
    terminal.point = newEnd.point;
    terminal.axis = { x: 0, y: 1, z: 0 };
    startPort.componentId = "main-a";
    endPort.componentId = "main-a";
    endPort.point = elbowIn.point;
    endPort.axis = { x: 1, y: -0.125 / 6, z: 0 };
    network.ports.push(elbowIn, elbowOut, middle, newEnd);
    oldMain.id = "main-a";
    oldMain.toPortId = endPort.id;
    const second: NetworkPipe = { id: "main-b", fromPortId: middle.id, toPortId: newEnd.id, sizeIn: 2, service: "drain", drainFlow: [middle.id, newEnd.id] };
    network.pipes.push(second);
    network.fittings.push({ id: "drain-elbow", type: "elbow", ports: [{ portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" }] });
    network.connections = network.connections.filter((connection) => connection.aPortId !== "main.end" && connection.bPortId !== "main.end");
    network.connections.push(
      { aPortId: endPort.id, bPortId: elbowIn.id },
      { aPortId: elbowOut.id, bPortId: middle.id },
      { aPortId: newEnd.id, bPortId: terminal.id },
    );
    alignPipeAxes(network, "main-a");
    alignPipeAxes(network, "main-b");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "drain connectivity" && finding.objectId === "lav")).toBe(false);
    expect(report.graphs.drain).toHaveLength(5);
  });

  it("keeps a drain path continuous through directly joined elbows", () => {
    const network = dryVentNetwork();
    const originalMain = network.pipes.find((item) => item.id === "main-drain")!;
    const start = network.ports.find((item) => item.id === originalMain.fromPortId)!;
    const end = network.ports.find((item) => item.id === originalMain.toPortId)!;
    const joint = { x: 18, y: 9.875, z: 0 };
    const terminalPoint = { ...end.point };
    const firstIn = port("elbow-1.in", "elbow-1", "in", joint, { x: -1, y: 0, z: 0 });
    const firstOut = port("elbow-1.out", "elbow-1", "out", joint, { x: 0, y: 0, z: 1 });
    const secondIn = port("elbow-2.in", "elbow-2", "in", joint, { x: 0, y: 0, z: -1 });
    const secondOut = port("elbow-2.out", "elbow-2", "out", joint, { x: 1, y: -1 / 48, z: 0 });
    const mainBFrom = port("main-b.from", "main-b", "from", joint, { x: -1, y: 1 / 48, z: 0 });
    const mainBTo = port("main-b.to", "main-b", "to", terminalPoint, { x: 1, y: 0, z: 0 });
    start.componentId = "main-a";
    end.componentId = "main-a";
    originalMain.id = "main-a";
    originalMain.toPortId = end.id;
    end.point = joint;
    const terminal = network.ports.find((item) => item.id === "main.terminal")!;
    terminal.point = terminalPoint;
    terminal.axis = { x: -1, y: 0, z: 0 };
    network.ports.push(firstIn, firstOut, secondIn, secondOut, mainBFrom, mainBTo);
    network.pipes.push({ id: "main-b", fromPortId: mainBFrom.id, toPortId: mainBTo.id, sizeIn: 2, service: "drain", drainFlow: [mainBFrom.id, mainBTo.id] });
    network.fittings.push(
      { id: "elbow-1", type: "elbow", ports: [{ portId: firstIn.id, role: "in" }, { portId: firstOut.id, role: "out" }] },
      { id: "elbow-2", type: "elbow", ports: [{ portId: secondIn.id, role: "in" }, { portId: secondOut.id, role: "out" }] },
    );
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("main.end"));
    network.connections.push(
      { aPortId: firstIn.id, bPortId: end.id },
      { aPortId: firstOut.id, bPortId: secondIn.id },
      { aPortId: secondOut.id, bPortId: mainBFrom.id },
      { aPortId: mainBTo.id, bPortId: terminal.id },
    );
    alignPipeAxes(network, "main-a");
    alignPipeAxes(network, "main-b");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "drain connectivity" && finding.objectId === "lav")).toBe(false);
    expect(report.graphs.drain).toHaveLength(6);
  });

  it("derives a shared wet-vent pipe in both graphs but returns needs_review for uncertain eligibility", () => {
    const network = wetWyeNetwork();
    const report = checkPortNetwork(network);
    const wet = network.pipes.find((item) => item.id === "wet-main")!;
    const wetDrainFrom = network.ports.find((item) => item.id === wet.drainFlow![0])!.id;
    const wetDrainTo = "main.terminal";
    expect(report.status).toBe("unsupported");
    expect(report.violations).toEqual([]);
    expect(report.graphs.drain).toContainEqual([wetDrainFrom, wetDrainTo]);
    expect(report.graphs.air).toContainEqual([wetDrainFrom, wetDrainTo]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility")).toBe(true);
    expect(report.unsupportedRules.some((rule) => rule.includes("clothes-washer"))).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology")).toBe(false);
  });

  it("applies checker status precedence from rejected through unsupported to review", () => {
    expect(checkPortNetwork(dryVentNetwork()).status).toBe("screened");

    const reviewedWetVent = wetWyeNetwork();
    const nonWasher = reviewedWetVent.fixtures.find((fixture) => fixture.id === "washer")!;
    nonWasher.kind = "other";
    nonWasher.type = "lavatory";
    expect(checkPortNetwork(reviewedWetVent).status).toBe("needs_review");

    expect(checkPortNetwork(wetWyeNetwork()).status).toBe("unsupported");

    const rejectedWithUnsupported = wetWyeNetwork();
    rejectedWithUnsupported.ports.find((item) => item.id === "main.terminal")!.axis = { x: 1, y: 0, z: 0 };
    const rejectedReport = checkPortNetwork(rejectedWithUnsupported);
    expect(rejectedReport.unsupportedRules).toHaveLength(1);
    expect(rejectedReport.status).toBe("rejected");
  });

  it("classifies the wet segment after a three-elbow wet-only scenario", () => {
    const report = checkPortNetwork(wetWyeWithElbowNetwork());
    expect(report.status).toBe("unsupported");
    expect(report.violations).toEqual([]);
    expect(report.violations.filter((finding) => finding.rule === "air connectivity")).toEqual([]);
    expect(report.violations.filter((finding) => finding.rule === "elbow port axes")).toEqual([]);
    expect(report.violations.filter((finding) => finding.rule === "port orientation")).toEqual([]);
  });

  it("reviews wet fixtures whose air ports are their own drain ports", () => {
    const network = wetWyeNetwork();
    for (const fixture of network.fixtures) {
      fixture.kind = "other";
      fixture.airPortId = fixture.drainPortId;
    }
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.filter((finding) => finding.rule === "wet-vent air path").map((finding) => finding.objectId).sort())
      .toEqual(["lav", "washer"]);
  });

  it("reviews a wet drain-root air port even when that root can reach the stack", () => {
    const network = wetWyeNetwork();
    const lav = network.fixtures.find((fixture) => fixture.id === "lav")!;
    lav.drainPortId = "wye.run-out";
    lav.airPortId = "wet-main.in";
    expect(lav.airPortId).not.toBe(lav.drainPortId);
    const report = checkPortNetwork(network);
    expect(report.graphs.air).toContainEqual(["wet-main.in", "main.terminal"]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === "lav")).toBe(true);
  });

  it("reviews a wet fixture whose air port is the declared stack terminal", () => {
    const network = wetWyeNetwork();
    for (const fixture of network.fixtures) {
      fixture.kind = "other";
      fixture.type = "lavatory";
    }
    network.fixtures[0].airPortId = network.terminals.airPortId;
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === network.fixtures[0].id)).toBe(true);
  });

  it("reviews a wet fixture whose air port aliases the final dry-rise terminal", () => {
    const network = mixedDirectElbowWetVentNetwork();
    const wetFixture = network.fixtures.find((fixture) => fixture.id === "second-fixture")!;
    wetFixture.airPortId = "dry-rise-final.to";
    const report = checkPortNetwork(network);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === wetFixture.id)).toBe(true);
  });

  it("reviews wet fixtures when the declared stack is isolated from the fixture network", () => {
    const network = wetNetworkWithDisconnectedStack();
    for (const fixture of network.fixtures) fixture.kind = "other";
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.filter((finding) => finding.rule === "wet-vent air path").map((finding) => finding.objectId).sort())
      .toEqual(["lav", "washer"]);
  });

  it("reviews an unvented single wet washer instead of treating review as proof of a pass", () => {
    const network = wetWyeNetwork();
    const washer = network.fixtures.find((fixture) => fixture.id === "washer")!;
    washer.airPortId = washer.drainPortId;
    network.fixtures = [washer];
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.unsupportedRules).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === "washer")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "washer")).toBe(true);
  });

  it("returns needs_review for a lavatory-to-lavatory wet vent without a washer", () => {
    const network = wetWyeNetwork();
    network.fixtures.find((fixture) => fixture.id === "washer")!.type = "lavatory";
    network.fixtures.find((fixture) => fixture.id === "washer")!.kind = "other";
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility")).toBe(true);
    expect(report.unsupportedRules).toEqual([]);
  });

  it("requires a wet-mode fixture before a shared drain can be classified as wet vent", () => {
    const network = dryVentNetworkWithTwoDrains();
    const report = checkPortNetwork(network);
    expect(report.status).toBe("screened");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.filter((finding) => finding.rule === "wet-vent eligibility")).toEqual([]);
    // In a valid dry layout, the dry air port is not on the directed drain
    // graph, so the topology test cannot treat it as a wet-vent takeoff.
    expect(report.graphs.drain.some(([from, to]) => from === "tee.vent" || to === "tee.vent")).toBe(false);
    expect(report.graphs.air.some(([from, to]) => from.includes("main-a") || to.includes("main-a"))).toBe(false);
  });

  it("does not let a single fixture's own drainage count as the other wet-vented fixture", () => {
    const network = wetWyeNetwork();
    const lav = network.fixtures.find((fixture) => fixture.id === "lav")!;
    network.fixtures = [lav];
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "lav")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "wet-main")).toBe(false);
    expect(report.graphs.air).not.toContainEqual(["wet-main.in", "main.terminal"]);
  });

  it("keeps a downstream shower separate from a wet segment through a second wye", () => {
    const report = checkPortNetwork(wetNetworkWithDownstreamWye());
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "wet-main")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "after-wye")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "lav")).toBe(false);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "toilet")).toBe(false);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "shower")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === "shower")).toBe(true);
    expect(report.unsupportedRules).toEqual([]);
  });

  it("does not extend a downstream fixture's wet path upstream across the second wye", () => {
    const network = wetNetworkWithDownstreamWye();
    network.fixtures = network.fixtures.filter((fixture) => fixture.id !== "toilet");
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "wet-main")).toBe(false);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "after-wye")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "lav")).toBe(false);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "shower")).toBe(true);
  });

  it("conservatively marks a downstream washer unsupported when its route overlaps a classified downstream segment", () => {
    const network = wetNetworkWithDownstreamWye();
    network.fixtures.find((fixture) => fixture.id === "shower")!.kind = "clothes-washer";
    network.fixtures.find((fixture) => fixture.id === "shower")!.type = "washing machine";
    const report = checkPortNetwork(network);
    // Until the adopted clause and the precise wet-section endpoint are
    // verified, every shared downstream segment in the modeled water tree is
    // conservatively treated as potentially wet-vented.
    expect(report.status).toBe("unsupported");
    expect(report.unsupportedRules).toHaveLength(1);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "after-wye")).toBe(true);
  });

  it("returns needs_review for a single wet fixture with no shared segment", () => {
    const network = wetWyeNetwork();
    const lav = network.fixtures.find((fixture) => fixture.id === "lav")!;
    lav.airPortId = "main.terminal";
    network.fixtures = [lav];
    const report = checkPortNetwork(network);
    expect(report.status).toBe("needs_review");
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent topology" && finding.objectId === "lav")).toBe(true);
  });

  it("does not infer a wet vent without another fixture, and reviews a wet fixture with no shared segment", () => {
    const noFixtures = wetWyeNetwork();
    noFixtures.fixtures = [];
    const pipeReview = checkPortNetwork(noFixtures);
    expect(pipeReview.needsReview.some((finding) => finding.objectId === "wet-main")).toBe(false);
    expect(pipeReview.graphs.air).not.toContainEqual(["wet-main.in", "main.terminal"]);
    expect(pipeReview.graphs.air.some(([from, to]) => from.includes("wet-main") || to.includes("wet-main"))).toBe(false);

    const noWetPipe = wetWyeNetwork();
    const wetMain = noWetPipe.pipes.find((pipe) => pipe.id === "wet-main")!;
    wetMain.sizeIn = 3;
    wetMain.service = "drain";
    noWetPipe.fixtures.forEach((fixture) => { fixture.airPortId = "stack.terminal"; });
    const fixtureReview = checkPortNetwork(noWetPipe);
    expect(fixtureReview.needsReview.some((finding) => finding.objectId === "lav")).toBe(true);
  });

  it("classifies small water-carrying pipes as wet vent from topology even if labeled drain", () => {
    const network = wetWyeNetwork();
    network.pipes.find((item) => item.id === "wet-main")!.service = "drain";
    const report = checkPortNetwork(network);
    expect(report.graphs.air).toContainEqual(["wet-main.in", "main.terminal"]);
    expect(report.needsReview.some((finding) => finding.objectId === "wet-main")).toBe(true);
    expect(report.violations.some((finding) => finding.rule === "air connectivity")).toBe(false);
  });

  it("reports washer wet-vent use as unsupported from topology and recognizes washing machine", () => {
    const network = wetWyeNetwork();
    network.fixtures.find((fixture) => fixture.id === "washer")!.type = "washing machine";
    const report = checkPortNetwork(network);
    expect(report.status).toBe("unsupported");
    expect(report.unsupportedRules).toHaveLength(1);
  });

  it("does not call a washer unsupported when its drain path contains no wet-vented segment", () => {
    const network = wetWyeNetwork();
    network.fixtures.find((fixture) => fixture.id === "washer")!.type = "utility sink";
    network.fixtures.find((fixture) => fixture.id === "washer")!.kind = "other";
    network.pipes.find((pipe) => pipe.id === "wet-main")!.sizeIn = 3;
    network.pipes.find((pipe) => pipe.id === "wet-main")!.service = "drain";
    const report = checkPortNetwork(network);
    expect(report.unsupportedRules).toEqual([]);
  });

  it("does not mark a washer unsupported when its valid branch joins after the wet segment", () => {
    const network = wetNetworkWithWasherJoiningAtTerminal();
    const report = checkPortNetwork(network);
    expect(report.unsupportedRules).toEqual([]);
    expect(report.violations).toEqual([]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility" && finding.objectId === "wet-main")).toBe(true);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent air path" && finding.objectId === "shower")).toBe(true);
  });

  it("classifies a clothes fixture by explicit kind regardless of its display type", () => {
    const network = wetWyeNetwork();
    network.fixtures.find((fixture) => fixture.id === "washer")!.type = "clothes";
    expect(checkPortNetwork(network).status).toBe("unsupported");
  });

  it("rejects an unknown explicit fixture kind", () => {
    const network = dryVentNetwork();
    (network.fixtures[0] as unknown as { kind: string }).kind = "washer-ish";
    expect(checkPortNetwork(network).status).toBe("rejected");
  });

  it("keeps a fixture's own small drain arm out of the wet-vent air graph", () => {
    const network = wetWyeNetwork();
    const report = checkPortNetwork(network);
    expect(report.graphs.air).not.toContainEqual(["washer-pipe.in", "wye.branch"]);
    expect(report.graphs.air).toContainEqual(["wet-main.in", "main.terminal"]);
    const pipeReviewIds = report.needsReview
      .filter((finding) => finding.rule === "wet-vent eligibility" && network.pipes.some((pipe) => pipe.id === finding.objectId))
      .map((finding) => finding.objectId);
    expect(pipeReviewIds).toEqual(["wet-main"]);
  });

  it("does not classify a shared-looking water segment whose outlet cannot reach the main", () => {
    const network = wetWyeNetwork();
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("main.terminal"));
    const report = checkPortNetwork(network);
    expect(report.needsReview.some((finding) => finding.objectId === "wet-main" && finding.rule === "wet-vent eligibility")).toBe(false);
  });

  it("rejects a tee-like branch angle on a wye", () => {
    const network = wetWyeNetwork();
    const branch = network.ports.find((item) => item.id === "wye.branch")!;
    branch.axis = { x: 0, y: 0, z: 1 };
    const pipeEnd = network.ports.find((item) => item.id === "washer-pipe.wye")!;
    pipeEnd.axis = { x: 0, y: 0, z: -1 };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "wye branch angle")).toBe(true);
  });

  it("rejects pipe axes that do not match the endpoint vector", () => {
    const network = dryVentNetwork();
    network.ports.find((item) => item.id === "dry-rise.bottom")!.axis = { x: -1, y: 0, z: 0 };
    network.ports.find((item) => item.id === "tee.vent")!.axis = { x: 1, y: 0, z: 0 };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "pipe port axes" && finding.objectId === "dry-rise")).toBe(true);
  });

  it("checks pipe to-end axis alignment with the declared tolerance", () => {
    const makeNetwork = (alignment: number) => {
      const network = dryVentNetwork();
      const pipe = network.pipes.find((item) => item.id === "main-drain")!;
      const from = network.ports.find((item) => item.id === pipe.fromPortId)!;
      const to = network.ports.find((item) => item.id === pipe.toPortId)!;
      const angle = Math.atan2(to.point.y - from.point.y, to.point.x - from.point.x) + Math.acos(alignment);
      to.axis = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
      const terminal = network.ports.find((item) => item.id === "main.terminal")!;
      terminal.axis = { x: -to.axis.x, y: -to.axis.y, z: -to.axis.z };
      return network;
    };
    expect(checkPortNetwork(makeNetwork(0.9901)).violations.some((finding) => finding.rule === "pipe port axes" && finding.objectId === "main-drain")).toBe(false);
    expect(checkPortNetwork(makeNetwork(0.9899)).violations.some((finding) => finding.rule === "pipe port axes" && finding.objectId === "main-drain")).toBe(true);
  });

  it("rejects a fixture air port that is the terminal or a drain port", () => {
    for (const airPortId of ["stack.terminal", "lav.out"]) {
      const network = dryVentNetwork();
      network.fixtures[0].airPortId = airPortId;
      const report = checkPortNetwork(network);
      expect(report.violations.some((finding) => finding.rule === "fixture air port")).toBe(true);
    }
  });

  it("rejects a fixture air port sharing the drain's physical root", () => {
    const network = dryVentNetwork();
    network.fixtures[0].airPortId = "lav-drain.from";
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "fixture air port" && finding.objectId === "lav")).toBe(true);
  });

  it("rejects a fixture air port on a distinct water-carrying node", () => {
    const network = dryVentNetwork();
    network.fixtures[0].airPortId = "tee.in";
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "fixture air port" && finding.objectId === "lav")).toBe(true);
  });

  it("rejects the same physical port as fixture drain and air without relying on its role name", () => {
    const network = dryVentNetwork();
    network.ports.find((item) => item.id === network.fixtures[0].drainPortId)!.role = "drain-vent";
    network.fixtures[0].airPortId = network.fixtures[0].drainPortId;
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "fixture air port")).toBe(true);
  });

  it("rejects a fixture air connection that cannot reach the stack terminal", () => {
    const network = dryVentNetwork();
    network.connections = network.connections.filter((connection) =>
      ![connection.aPortId, connection.bPortId].includes("stack.terminal"));
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "air connectivity")).toBe(true);
  });

  it("checks the takeoff air coupling includes both drain-in and drain-out", () => {
    const network = dryVentNetwork();
    const report = checkPortNetwork(network);
    const ventNode = "dry-rise.bottom";
    const incidentAirEdges = report.graphs.air.filter(([a, b]) => a === ventNode || b === ventNode);
    expect(incidentAirEdges.map(([a, b]) => a === ventNode ? b : a)).toEqual(expect.arrayContaining(["tee.in", "main-drain.tee"]));
  });

  it("rejects missing, displaced, or misoriented physical connections", () => {
    const missing = dryVentNetwork();
    missing.connections.pop();
    expect(checkPortNetwork(missing).violations.some((finding) => finding.rule === "port connection")).toBe(true);

    const displaced = dryVentNetwork();
    displaced.ports.find((item) => item.id === "lav-drain.from")!.point.x = 1;
    expect(checkPortNetwork(displaced).violations.some((finding) => finding.rule === "port position")).toBe(true);

    const misoriented = dryVentNetwork();
    misoriented.ports.find((item) => item.id === "stack.terminal")!.axis = { x: 1 / Math.sqrt(2), y: 1 / Math.sqrt(2), z: 0 };
    expect(checkPortNetwork(misoriented).violations.some((finding) => finding.rule === "port orientation")).toBe(true);
  });

  it("rejects a dry vent pipe that also declares drainage flow", () => {
    const network = dryVentNetwork();
    const vent = network.pipes.find((item) => item.id === "dry-rise")!;
    vent.drainFlow = [vent.fromPortId, vent.toPortId];
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "drain direction" && finding.objectId === "dry-rise")).toBe(true);
  });

  it("rejects duplicate fixtures that share a drain port", () => {
    const network = dryVentNetwork();
    network.fixtures.push({ ...network.fixtures[0], id: "lav-duplicate" });
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "duplicate fixture drain port")).toBe(true);
  });

  it("returns rejected for null nested or top-level entries instead of throwing", () => {
    const network = dryVentNetwork();
    const badNetworks = [
      { ...network, pipes: [...network.pipes, null] },
      { ...network, connections: [...network.connections, null] },
      { ...network, fittings: [{ ...network.fittings[0], ports: [...network.fittings[0].ports, null] }] },
    ] as unknown as PortNetwork[];
    for (const bad of badNetworks) {
      expect(() => checkPortNetwork(bad)).not.toThrow();
      expect(checkPortNetwork(bad).status).toBe("rejected");
    }
  });

  it("rejects null port records without throwing", () => {
    const network = dryVentNetwork();
    network.ports.push(null as unknown as NetworkPort);
    expect(() => checkPortNetwork(network)).not.toThrow();
    const report = checkPortNetwork(network);
    expect(report.status).toBe("rejected");
    expect(report.violations.some((finding) => finding.rule === "port network format")).toBe(true);
  });

  it("rejects null fixture records without throwing", () => {
    const network = dryVentNetwork();
    network.fixtures.push(null as unknown as PortNetwork["fixtures"][number]);
    expect(() => checkPortNetwork(network)).not.toThrow();
    const report = checkPortNetwork(network);
    expect(report.status).toBe("rejected");
    expect(report.violations.some((finding) => finding.rule === "port network format")).toBe(true);
  });

  it("rejects a zero-length pipe centerline", () => {
    const network = dryVentNetwork();
    const bottom = network.ports.find((item) => item.id === "dry-rise.bottom")!;
    const top = network.ports.find((item) => item.id === "dry-rise.top")!;
    const stack = network.ports.find((item) => item.id === "stack.terminal")!;
    top.point = { ...bottom.point };
    stack.point = { ...bottom.point };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "pipe port axes" && finding.objectId === "dry-rise")).toBe(true);
  });

  it("rejects duplicate fixture IDs", () => {
    const network = dryVentNetwork();
    network.fixtures.push({ ...network.fixtures[0], drainPortId: "lav.out" });
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "duplicate fixture id")).toBe(true);
  });

  it("allows UPC 1/8 inch per foot only for 4-inch-plus with explicit impracticality and AHJ approval", () => {
    const makeGradeNetwork = (sizeIn: number, grade708Exception?: PortNetwork["grade708Exception"]) => {
      const network = dryVentNetwork();
      const pipe = network.pipes.find((item) => item.id === "main-drain")!;
      pipe.sizeIn = sizeIn;
      const upstream = network.ports.find((item) => item.id === pipe.drainFlow![0])!;
      const downstream = network.ports.find((item) => item.id === pipe.drainFlow![1])!;
      const run = Math.hypot(downstream.point.x - upstream.point.x, downstream.point.z - upstream.point.z);
      downstream.point.y = upstream.point.y - run * 0.125 / 12;
      network.ports.find((item) => item.id === "main.terminal")!.point = { ...downstream.point };
      alignPipeAxes(network, pipe.id);
      network.grade708Exception = grade708Exception;
      return network;
    };
    const ordinary = checkPortNetwork(makeGradeNetwork(4));
    expect(ordinary.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);
    const approved = checkPortNetwork(makeGradeNetwork(4, {
      impracticalFourInchSlopeException: true,
      approvedFourInchSlopeException: true,
    }));
    expect(approved.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(false);
    const threeInch = checkPortNetwork(makeGradeNetwork(3, {
      impracticalFourInchSlopeException: true,
      approvedFourInchSlopeException: true,
    }));
    expect(threeInch.violations.some((finding) => finding.rule === "minimum drain grade")).toBe(true);
  });

  it("rejects a wye whose branch flow points upstream", () => {
    const network = wetWyeNetwork();
    const branch = network.ports.find((item) => item.id === "wye.branch")!;
    branch.axis = { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 };
    const pipeEnd = network.ports.find((item) => item.id === "washer-pipe.wye")!;
    pipeEnd.axis = { x: -branch.axis.x, y: 0, z: -branch.axis.z };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "wye downstream orientation")).toBe(true);
  });

  it("rejects a wye whose first run inlet points upstream", () => {
    const network = wetWyeNetwork();
    network.ports.find((item) => item.id === "wye.run-in")!.axis = { x: 1, y: 0, z: 0 };
    network.ports.find((item) => item.id === "lav-pipe.wye")!.axis = { x: -1, y: 0, z: 0 };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "wye downstream orientation" && finding.objectId === "wye")).toBe(true);
  });

  it("requires a steep drain run past 45 degrees to be represented as a vertical drop", () => {
    const network = dryVentNetwork();
    const end = network.ports.find((item) => item.id === "main.end")!;
    const terminal = network.ports.find((item) => item.id === "main.terminal")!;
    end.point = { x: 13, y: 8, z: 0 };
    terminal.point = { ...end.point };
    alignPipeAxes(network, "main-drain");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "vertical drop representation")).toBe(true);
    expect(report.warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(true);
  });

  it("accepts a drop past 45 degrees when the pipe is represented vertically", () => {
    const network = dryVentNetwork();
    const drainOut = network.ports.find((item) => item.id === "tee.out")!;
    const pipeStart = network.ports.find((item) => item.id === "main-drain.tee")!;
    drainOut.axis = { x: 0, y: -1, z: 0 };
    pipeStart.axis = { x: 0, y: 1, z: 0 };
    const end = network.ports.find((item) => item.id === "main.end")!;
    const terminal = network.ports.find((item) => item.id === "main.terminal")!;
    end.point = { x: 12, y: 8, z: 0 };
    terminal.point = { ...end.point };
    end.axis = { x: 0, y: -1, z: 0 };
    terminal.axis = { x: 0, y: 1, z: 0 };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "vertical drop representation")).toBe(false);
  });

  it("marks horizontal drainage slope over 1/2 inch per foot amber", () => {
    const network = dryVentNetwork();
    const end = network.ports.find((item) => item.id === "main.end")!;
    const terminal = network.ports.find((item) => item.id === "main.terminal")!;
    end.point = { x: 24, y: 9, z: 0 };
    terminal.point = { ...end.point };
    alignPipeAxes(network, "main-drain");
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "vertical drop representation")).toBe(false);
    expect(report.warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(true);
  });

  it("accepts exactly 45 degrees as a drain run while rejecting a 60-degree nonvertical pipe", () => {
    const exact45 = dryVentNetwork();
    const end45 = exact45.ports.find((item) => item.id === "main.end")!;
    const terminal45 = exact45.ports.find((item) => item.id === "main.terminal")!;
    end45.point = { x: 13, y: 9, z: 0 };
    terminal45.point = { ...end45.point };
    alignPipeAxes(exact45, "main-drain");
    expect(checkPortNetwork(exact45).violations.some((finding) => finding.rule === "vertical drop representation")).toBe(false);

    const at60 = dryVentNetwork();
    const end60 = at60.ports.find((item) => item.id === "main.end")!;
    const terminal60 = at60.ports.find((item) => item.id === "main.terminal")!;
    end60.point = { x: 13, y: 10 - Math.sqrt(3), z: 0 };
    terminal60.point = { ...end60.point };
    alignPipeAxes(at60, "main-drain");
    expect(checkPortNetwork(at60).violations.some((finding) => finding.rule === "vertical drop representation")).toBe(true);
  });

  it("does not warn at exactly 1/2 inch per foot but warns above it", () => {
    const atHalf = dryVentNetwork();
    const end = atHalf.ports.find((item) => item.id === "main.end")!;
    const terminal = atHalf.ports.find((item) => item.id === "main.terminal")!;
    end.point = { x: 24, y: 9.5, z: 0 };
    terminal.point = { ...end.point };
    alignPipeAxes(atHalf, "main-drain");
    expect(checkPortNetwork(atHalf).warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(false);
    end.point.y = 9.25;
    terminal.point = { ...end.point };
    alignPipeAxes(atHalf, "main-drain");
    expect(checkPortNetwork(atHalf).warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(true);
  });

  it("rejects a drain whose directed path does not reach the main", () => {
    const network = dryVentNetwork();
    const pipe = network.pipes.find((item) => item.id === "lav-drain")!;
    pipe.drainFlow = [pipe.toPortId, pipe.fromPortId];
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "drain connectivity" && finding.objectId === "lav")).toBe(true);
  });

  it("rejects wet-vent flow that does not continue to the main through the drain graph", () => {
    const network = wetWyeNetwork();
    const wet = network.pipes.find((item) => item.id === "wet-main")!;
    wet.drainFlow = [wet.toPortId, wet.fromPortId];
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "wet-vent drain tie-in")).toBe(true);
  });

  it("rejects colliding outside-diameter envelopes for two non-connected pipes", () => {
    const network = clearanceProbeNetwork([
      { id: "crossing-a", from: { x: 0, y: 12, z: 0 }, to: { x: 20, y: 11.5, z: 0 } },
      { id: "crossing-b", from: { x: 10, y: 11, z: -10 }, to: { x: 10, y: 10.5, z: 10 } },
    ]);
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "pipe clearance" &&
      finding.objectId === "crossing-a/crossing-b")).toBe(true);
  });

  it("allows independent pipe runs when their outside-diameter envelopes are separated", () => {
    const network = clearanceProbeNetwork([
      { id: "clear-a", from: { x: 0, y: 12, z: 0 }, to: { x: 20, y: 11.5, z: 0 } },
      { id: "clear-b", from: { x: 0, y: 20, z: 8 }, to: { x: 20, y: 19.5, z: 8 } },
    ]);
    expect(checkPortNetwork(network).violations.filter((finding) => finding.rule === "pipe clearance")).toEqual([]);
  });

  it("allows directly connected pipe segments to meet at their shared endpoint", () => {
    const network = clearanceProbeNetwork([
      { id: "direct-a", from: { x: 0, y: 20, z: 0 }, to: { x: 10, y: 20, z: 0 } },
      { id: "direct-b", from: { x: 10, y: 20, z: 0 }, to: { x: 20, y: 20, z: 0 } },
    ]);
    network.connections.push({ aPortId: "direct-a.to", bPortId: "direct-b.from" });
    expect(checkPortNetwork(network).violations.filter((finding) => finding.rule === "pipe clearance")).toEqual([]);
  });

  it("allows two fittings joined by a longer connecting nipple", () => {
    const network = clearanceProbeNetwork([
      { id: "large-run-a", from: { x: -10, y: 20, z: 0 }, to: { x: 0, y: 20, z: 0 }, sizeIn: 3 },
      { id: "long-nipple", from: { x: 0, y: 20, z: 0 }, to: { x: 3, y: 20, z: 0 }, sizeIn: 2 },
      { id: "large-run-b", from: { x: 3, y: 20, z: 0 }, to: { x: 13, y: 20, z: 0 }, sizeIn: 3 },
    ]);
    const fittingAIn = port("nipple-elbow-a.in", "nipple-elbow-a", "in",
      { x: 0, y: 20, z: 0 }, { x: -1, y: 0, z: 0 });
    const fittingAOut = port("nipple-elbow-a.out", "nipple-elbow-a", "out",
      { x: 0, y: 20, z: 0 }, { x: 1, y: 0, z: 0 });
    const fittingBIn = port("nipple-elbow-b.in", "nipple-elbow-b", "in",
      { x: 3, y: 20, z: 0 }, { x: -1, y: 0, z: 0 });
    const fittingBOut = port("nipple-elbow-b.out", "nipple-elbow-b", "out",
      { x: 3, y: 20, z: 0 }, { x: 1, y: 0, z: 0 });
    network.ports.push(fittingAIn, fittingAOut, fittingBIn, fittingBOut);
    network.fittings.push(
      { id: "nipple-elbow-a", type: "elbow", ports: [
        { portId: fittingAIn.id, role: "in" }, { portId: fittingAOut.id, role: "out" },
      ] },
      { id: "nipple-elbow-b", type: "elbow", ports: [
        { portId: fittingBIn.id, role: "in" }, { portId: fittingBOut.id, role: "out" },
      ] },
    );
    network.connections.push(
      { aPortId: "large-run-a.to", bPortId: fittingAIn.id },
      { aPortId: fittingAOut.id, bPortId: "long-nipple.from" },
      { aPortId: "long-nipple.to", bPortId: fittingBIn.id },
      { aPortId: fittingBOut.id, bPortId: "large-run-b.from" },
    );
    expect(checkPortNetwork(network).violations.filter((finding) => finding.rule === "fitting clearance")).toEqual([]);
  });

  it("rejects an unconnected pipe passing through a declared fitting envelope", () => {
    const network = clearanceProbeNetwork([
      { id: "nearby-pipe", from: { x: 50, y: 50, z: 40 }, to: { x: 50, y: 50, z: 60 } },
    ]);
    const center = { x: 50, y: 50, z: 50 };
    const elbowIn = port("clearance-elbow.in", "clearance-elbow", "in", center, { x: -1, y: 0, z: 0 });
    const elbowOut = port("clearance-elbow.out", "clearance-elbow", "out", center, { x: 0, y: 1, z: 0 });
    const inJoint = port("clearance-elbow.in-joint", "clearance-elbow.in-joint-owner", "out", center, { x: 1, y: 0, z: 0 });
    const outJoint = port("clearance-elbow.out-joint", "clearance-elbow.out-joint-owner", "in", center, { x: 0, y: -1, z: 0 });
    network.ports.push(elbowIn, elbowOut, inJoint, outJoint);
    network.connections.push({ aPortId: elbowIn.id, bPortId: inJoint.id },
      { aPortId: elbowOut.id, bPortId: outJoint.id });
    network.fittings.push({ id: "clearance-elbow", type: "elbow", ports: [
      { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
    ] });
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "fitting clearance" &&
      finding.objectId === "clearance-elbow/nearby-pipe")).toBe(true);
  });

  it("allows fitting envelopes that meet at an explicit port connection", () => {
    const network = dryVentNetwork();
    const center = { x: 50, y: 50, z: 50 };
    const firstIn = port("joined-elbow-1.in", "joined-elbow-1", "in", center, { x: -1, y: 0, z: 0 });
    const firstOut = port("joined-elbow-1.out", "joined-elbow-1", "out", center, { x: 0, y: 1, z: 0 });
    const secondIn = port("joined-elbow-2.in", "joined-elbow-2", "in", center, { x: 0, y: -1, z: 0 });
    const secondOut = port("joined-elbow-2.out", "joined-elbow-2", "out", center, { x: 1, y: 0, z: 0 });
    network.ports.push(firstIn, firstOut, secondIn, secondOut);
    network.fittings.push(
      { id: "joined-elbow-1", type: "elbow", ports: [
        { portId: firstIn.id, role: "in" }, { portId: firstOut.id, role: "out" },
      ] },
      { id: "joined-elbow-2", type: "elbow", ports: [
        { portId: secondIn.id, role: "in" }, { portId: secondOut.id, role: "out" },
      ] },
    );
    network.connections.push({ aPortId: firstOut.id, bPortId: secondIn.id });
    const report = checkPortNetwork(network);
    expect(report.violations.filter((finding) => finding.rule === "fitting clearance")).toEqual([]);
  });
});
