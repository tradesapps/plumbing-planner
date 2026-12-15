import { describe, expect, it } from "vitest";
import { checkPortNetwork, type NetworkFitting, type NetworkPipe, type NetworkPort, type PortNetwork } from "../src/lane3/port-network-checker";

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
    fixtures: [{ id: "lav", type: "lavatory", drainPortId: "lav.out", airPortId: "tee.vent", ventMode: "dry", floodRimElevationIn: 20 }],
    terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal" },
  };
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
      { id: "lav", type: "lavatory", drainPortId: "lav.out", airPortId: "wye.run-in", ventMode: "wet", floodRimElevationIn: 40 },
      { id: "washer", type: "clothes washer", drainPortId: "washer.out", airPortId: "wye.branch", ventMode: "wet", floodRimElevationIn: 40 },
    ],
    terminals: { drainPortId: "main.terminal", airPortId: "main.terminal" },
  };
}

describe("lane3 independent port-network checker", () => {
  it("derives dry vents only in the air graph and accepts an exact 45-degree rise above the flood rim", () => {
    const report = checkPortNetwork(dryVentNetwork());
    expect(report.violations).toEqual([]);
    expect(report.status).toBe("screened");
    expect(report.graphs.drain.some(([a, b]) => a.includes("dry-rise") || b.includes("dry-rise"))).toBe(false);
    expect(report.graphs.air.some(([a, b]) => a.includes("dry-rise") || b.includes("dry-rise"))).toBe(true);
    expect(report.warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(false);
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

  it("rejects a dry vent that does not rise at least 45 degrees until above the flood rim", () => {
    const network = dryVentNetwork();
    const top = network.ports.find((item) => item.id === "dry-rise.top")!;
    const terminal = network.ports.find((item) => item.id === "stack.terminal")!;
    top.point = { x: 30, y: 15, z: 0 };
    terminal.point = { ...top.point };
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise")).toBe(true);
    expect(report.violations.some((finding) => finding.rule === "UPC 905 dry vent rise to flood rim")).toBe(true);
  });

  it("derives a shared wet-vent pipe in both graphs but returns needs_review for uncertain eligibility", () => {
    const network = wetWyeNetwork();
    const report = checkPortNetwork(network);
    const wet = network.pipes.find((item) => item.id === "wet-main")!;
    const wetDrainFrom = network.ports.find((item) => item.id === wet.drainFlow![0])!.id;
    const wetDrainTo = "main.terminal";
    expect(report.status).toBe("needs_review");
    expect(report.violations).toEqual([]);
    expect(report.graphs.drain).toContainEqual([wetDrainFrom, wetDrainTo]);
    expect(report.graphs.air).toContainEqual([wetDrainFrom, wetDrainTo]);
    expect(report.needsReview.some((finding) => finding.rule === "wet-vent eligibility")).toBe(true);
    expect(report.unsupportedRules.some((rule) => rule.includes("clothes-washer"))).toBe(true);
  });

  it("does not create an air path through a drain-only wye", () => {
    const network = wetWyeNetwork();
    network.pipes.find((item) => item.id === "wet-main")!.service = "drain";
    const report = checkPortNetwork(network);
    expect(report.graphs.air).toEqual([]);
    expect(report.violations.some((finding) => finding.rule === "air connectivity")).toBe(true);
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

  it("requires a steep drain run past 45 degrees to be represented as a vertical drop", () => {
    const network = dryVentNetwork();
    const end = network.ports.find((item) => item.id === "main.end")!;
    const terminal = network.ports.find((item) => item.id === "main.terminal")!;
    end.point = { x: 13, y: 8, z: 0 };
    terminal.point = { ...end.point };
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
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "vertical drop representation")).toBe(false);
    expect(report.warnings.some((finding) => finding.rule === "steep horizontal drain")).toBe(true);
  });

  it("rejects wet-vent flow that does not continue to the main through the drain graph", () => {
    const network = wetWyeNetwork();
    const wet = network.pipes.find((item) => item.id === "wet-main")!;
    wet.drainFlow = [wet.toPortId, wet.fromPortId];
    const report = checkPortNetwork(network);
    expect(report.violations.some((finding) => finding.rule === "wet-vent drain tie-in")).toBe(true);
  });
});
