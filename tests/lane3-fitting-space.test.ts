import { beforeAll, describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { auditFittingSpace } from "../src/lane3/fitting-space";
import { loadBuiltinLane3Route } from "../src/lane3/builtin-routes";
import { checkPortNetwork, type NetworkPort, type PortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks } from "../src/lane3/port-network-search";

describe("catalog spacing on a shared bathroom drain", () => {
  const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxBoxes: 8 });
  if (adapted.status !== "ready") throw new Error("Missing measured site");
  const { input, site } = adapted;
  let network: PortNetwork;
  beforeAll(() => {
    const loaded = loadBuiltinLane3Route("shared-drain");
    if (!loaded.checkerNetwork) throw new Error(loaded.conversionError ?? "shared-drain conversion failed");
    expect(loaded.saved.selection?.yellowAlternative).toBe(true);
    network = loaded.checkerNetwork;
  });

  it("uses an in-wall lavatory vent and brings the washer in downstream of the wet section", () => {
    const checked = checkPortNetwork(network, site);
    expect(checked.status).toBe("rejected");
    expect(checked.violations.some(f => f.rule === "move-hole new penetration")).toBe(true);
    expect(checked.violations.some(f => f.rule === "wall face breakout")).toBe(true);
    expect(checked.violations.some(f => f.rule === "horizontal dry vent slope")).toBe(true);
    expect(checked.violations.some(f => f.rule === "fitting space")).toBe(true);
    expect(checked.unsupportedRules).toEqual([]);
    expect([...new Set(checked.needsReview.map(f => f.rule))]).toEqual(["wet-vent eligibility"]);
    expect(network.fixtures.filter(f => f.ventMode === "wet").map(f => f.kind).sort())
      .toEqual(["shower", "water-closet"]);
    expect(network.modifications?.some(m => m.kind === "joist-bore")).toBe(false);
    expect(network.modifications?.filter(m => m.kind === "move-hole")).toHaveLength(3);
    const point = (id: string) => network.ports.find(p => p.id === id)!.point;
    expect(point("wye.fixture-3.run-in").z).toBeGreaterThan(point("wye.fixture-2.run-out").z);
    // Either side is available. Verify the whole pipe clears the stud within flex.
    const stud = site.members.find(m => m.id === "stud-5")!;
    const outletX = point("fixture-1.outlet").x;
    expect(Math.abs(outletX - 64)).toBeLessThanOrEqual(3);
    expect(Math.max(stud.box.min.x - outletX, outletX - stud.box.max.x))
      .toBeGreaterThanOrEqual(2.375 / 2 + site.pipeClearanceIn);
    for (const p of network.pipes.filter(p => p.id.startsWith("dry-rise."))) {
      expect(point(p.fromPortId).z).toBeCloseTo(1.75);
      expect(point(p.toPortId).z).toBeCloseTo(1.75);
    }
  });

  it("reserves a 2-inch stack offset for nine DFU and preserves the existing top-plate holes", () => {
    const audit = auditFittingSpace(network, site);
    const common = audit.pieces.filter(p => p.pipeId.startsWith("air-stack-"));
    expect(common.map(p => p.sizeIn)).toEqual([2, 2, 2]);
    expect(common[0].gapIn).toBeCloseTo(0.25);
    expect(common[1].fromFaceIn).toBeCloseTo(0.5 + 0.84375);
    expect(common[1].gapIn).toBeGreaterThan(1);
    const bends = audit.turns.filter(t => t.id.startsWith("air-stack-"));
    expect(bends).toHaveLength(2);
    for (const bend of bends) expect(bend.degrees).toBeCloseTo(22.5, 6);
    expect(network.pipes.find(p => p.id === "air-stack-rise")!.penetrations?.map(p => p.openingId).sort())
      .toEqual(["existing-stack:plate-top-1", "existing-stack:plate-top-2"]);
    expect(network.pipes.filter(p => p.id.startsWith("air-header.")).map(p => p.sizeIn)).toEqual([1.5, 1.5]);
    const shared = audit.pieces.filter(p => p.supplementalVent);
    expect(shared).toHaveLength(6);
    expect(shared.every(p => p.service === "drain" && p.sizeIn === 2)).toBe(true);
  });

  it("catches a tee pushed back into a header bore and an undersized stack opening", () => {
    const moved = structuredClone(network);
    const inlet = moved.ports.find(p => p.id === "air-header.1.to")!;
    const face = auditFittingSpace(network, site).pieces.find(p => p.pipeId === "air-header.1")!.toFaceIn!;
    const stud = site.members.find(m => m.id === "stud-4")!;
    expect(inlet.point.x - face - stud.box.max.x).toBeCloseTo(site.pipeClearanceIn);
    inlet.point.x = stud.box.max.x + face - 0.125;
    expect(auditFittingSpace(moved, site).blockers).toContainEqual(
      expect.stringMatching(/air-header.1 fitting reaches undersized .*stud-4/));
    const narrow = structuredClone(site);
    narrow.openings.find(o => o.id === "existing-stack:plate-top-1")!.diameterIn = 2;
    expect(checkPortNetwork(network, narrow).violations).toContainEqual(
      expect.objectContaining({ rule: "opening too small", objectId: "existing-stack:plate-top-1" }));
  });

  it("checks the larger lavatory dry leg at the prior positive vanity position", () => {
    const trial = structuredClone(input);
    const lav = trial.fixtures.find(f => f.kind === "lavatory")!;
    lav.ventSizeIn = 2;
    // Reuse the priced +2.1875 in shift from the earlier four-fixture witness.
    // Local z is the measured wall's x axis.
    const shift = 2.1875;
    expect(shift).toBeLessThanOrEqual(lav.flexIn!);
    lav.originalDrainOutlet = { ...lav.drainOutlet };
    lav.drainOutlet.z += shift;
    lav.planPosition!.z += shift;
    lav.flexIn = 0;
    const candidates: PortNetwork[] = [];
    const result = searchPortNetworks({ ...trial, onCandidateEvaluated(route) { candidates.push(route); } });
    expect(result.status).not.toBe("feasible");
    expect(candidates.length).toBeGreaterThan(0);
    const sized = candidates.find(route => route.pipes.find(p => p.id === "air-header.2")?.sizeIn === 2
      && route.pipes.filter(p => p.id.startsWith("dry-rise.fixture-1")).every(p => p.sizeIn === 2)
      && route.pipes.find(p => p.id === "air-header.2")?.penetrations?.some(p => p.memberId === "stud-5")
      && route.modifications?.some(m => m.kind === "stud-sister" && m.memberId === "stud-5"));
    expect(sized).toBeDefined();
    const check = checkPortNetwork(sized!, site);
    expect(check.violations.some(f => f.rule === "horizontal dry vent slope" || f.rule === "fitting space"
      || f.rule === "wall face breakout" || f.rule === "move-hole new penetration")).toBe(true);
    expect(check.unsupportedRules).toEqual([]);
    const pipe = (id: string) => sized!.pipes.find(p => p.id === id)!;
    expect(pipe("air-header.1").sizeIn).toBe(1.5);
    expect(pipe("air-header.2").sizeIn).toBe(2);
    expect(pipe("air-header.2").penetrations?.map(p => p.memberId)).toEqual(["stud-5", "stud-5:sister:negative"]);
    const rises = sized!.pipes.filter(p => p.id.startsWith("dry-rise.fixture-1"));
    expect(rises.map(p => p.sizeIn)).toEqual([2, 2, 2]);
    expect(sized!.modifications?.some(m => m.kind === "stud-sister" && m.memberId === "stud-5")).toBe(true);
  }, 120000);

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

  it("matches a graded 1.5-inch vent elbow to the catalog bend while keeping the spatial angle", () => {
    const port = (id: string, componentId: string, role: string, point: NetworkPort["point"],
      axis: NetworkPort["axis"]): NetworkPort => ({ id, componentId, role, point, axis });
    const start = { x: 12, y: 10.25, z: 0 };
    const riseTop = { x: 12, y: 30, z: 0 };
    const headerEnd = { x: 24, y: 30.25, z: 0 };
    const diagonal = { x: 1 / Math.sqrt(2), y: 1 / Math.sqrt(2), z: 0 };
    const network: PortNetwork = {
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
        port("dry-rise.top", "dry-rise", "to", riseTop, { x: 0, y: 1, z: 0 }),
        port("elbow.in", "vent-ell", "in", riseTop, { x: 0, y: -1, z: 0 }),
        port("elbow.out", "vent-ell", "out", riseTop, { x: -1, y: 0, z: 0 }),
        port("header.from", "air-header.1", "from", riseTop, { x: -1, y: 0, z: 0 }),
        port("header.to", "air-header.1", "to", headerEnd, { x: 1, y: 0, z: 0 }),
        port("stack.terminal", "stack-terminal", "air", headerEnd, { x: -1, y: 0, z: 0 }),
      ],
      pipes: [
        { id: "lav-drain", fromPortId: "lav-drain.from", toPortId: "lav-drain.tee", sizeIn: 2, service: "drain",
          drainFlow: ["lav-drain.from", "lav-drain.tee"] },
        { id: "main-drain", fromPortId: "main-drain.tee", toPortId: "main.end", sizeIn: 2, service: "drain",
          drainFlow: ["main-drain.tee", "main.end"] },
        { id: "dry-rise", fromPortId: "dry-rise.bottom", toPortId: "dry-rise.top", sizeIn: 1.5, service: "dry-vent" },
        { id: "air-header.1", fromPortId: "header.from", toPortId: "header.to", sizeIn: 1.5, service: "dry-vent" },
      ],
      fittings: [
        { id: "tee", type: "vent-takeoff", ports: [
          { portId: "tee.in", role: "drain-in" }, { portId: "tee.out", role: "drain-out" }, { portId: "tee.vent", role: "vent" },
        ] },
        { id: "vent-ell", type: "elbow", ports: [{ portId: "elbow.in", role: "in" }, { portId: "elbow.out", role: "out" }] },
      ],
      connections: [
        { aPortId: "lav.out", bPortId: "lav-drain.from" },
        { aPortId: "lav-drain.tee", bPortId: "tee.in" },
        { aPortId: "tee.out", bPortId: "main-drain.tee" },
        { aPortId: "main.end", bPortId: "main.terminal" },
        { aPortId: "tee.vent", bPortId: "dry-rise.bottom" },
        { aPortId: "dry-rise.top", bPortId: "elbow.in" },
        { aPortId: "elbow.out", bPortId: "header.from" },
        { aPortId: "header.to", bPortId: "stack.terminal" },
      ],
      fixtures: [{ id: "lav", type: "lavatory", kind: "lavatory", drainPortId: "lav.out", airPortId: "tee.vent",
        ventMode: "dry", floodRimElevationIn: 20 }],
      terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal" },
    };
    const align = (pipeId: string) => {
      const pipe = network.pipes.find((item) => item.id === pipeId)!;
      const from = network.ports.find((item) => item.id === pipe.fromPortId)!;
      const to = network.ports.find((item) => item.id === pipe.toPortId)!;
      const vector = { x: to.point.x - from.point.x, y: to.point.y - from.point.y, z: to.point.z - from.point.z };
      const magnitude = Math.hypot(vector.x, vector.y, vector.z);
      from.axis = { x: -vector.x / magnitude, y: -vector.y / magnitude, z: -vector.z / magnitude };
      to.axis = { x: vector.x / magnitude, y: vector.y / magnitude, z: vector.z / magnitude };
      for (const endpoint of [from, to]) {
        const mate = network.connections.find((connection) =>
          connection.aPortId === endpoint.id || connection.bPortId === endpoint.id);
        if (!mate) continue;
        const otherId = mate.aPortId === endpoint.id ? mate.bPortId : mate.aPortId;
        network.ports.find((item) => item.id === otherId)!.axis = { x: -endpoint.axis.x, y: -endpoint.axis.y, z: -endpoint.axis.z };
      }
    };
    align("dry-rise");
    align("air-header.1");
    const checked = checkPortNetwork(network);
    expect(checked.status).toBe("screened");
    expect(checked.violations).toEqual([]);
    const audit = auditFittingSpace(network);
    expect(audit.status).not.toBe("blocked");
    expect(audit.blockers).not.toContain("vent-ell has no matching catalog bend");
    const turn = audit.turns.find((item) => item.id === "vent-ell")!;
    expect(turn.part).toBe("vent-ell");
    expect(turn.degrees).toBeCloseTo(88.8065, 4);
    expect(turn.nominalDegrees).toBeCloseTo(90, 6);
    expect(audit.pieces.find((piece) => piece.pipeId === "air-header.1")?.gapIn).toBeCloseTo(10.065, 3);
  });
});
