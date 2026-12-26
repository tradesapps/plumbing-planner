import { defaultConstraints } from "../../src/job";
import type { PortNetwork, PortPoint, NetworkFitting, NetworkPort } from "../../src/lane3/port-network-checker";
import type { Lane3Site } from "../../src/lane3/site";
import type { PortNetworkSearchInput } from "../../src/lane3/port-network-search";
import type { Material } from "../../src/types";

// World inches. Build a tree from fitting centers. There is no solver import at runtime.
const at = (x: number, y: number, z: number) => ({ x, y, z });
class Plant {
  network: PortNetwork = {
    ports: [], connections: [], pipes: [], fixtures: [], fittings: [],
    terminals: { upstreamDrainPortId: "source", drainPortId: "sink", airPortId: "stack" },
  };
  port(id: string, role: string, point: PortPoint, componentId = id) {
    const p = { id, componentId, role, point, axis: at(0, 0, 0) };
    this.network.ports.push(p);
    return p;
  }
  fit(id: string, type: NetworkFitting["type"], center: PortPoint, roles: string[]) {
    const ends = roles.map(r => this.port(id + "." + r, r,
      r === "vent" ? { ...center, y: center.y + 0.125 } : center, id));
    this.network.fittings.push({ id, type, ports: ends.map(p => ({ portId: p.id, role: p.role })) });
    return ends;
  }
  pipe(id: string, a: NetworkPort, b: NetworkPort, sizeIn: number, service: "drain" | "wet-vent" | "dry-vent" = "drain") {
    const x = b.point.x - a.point.x, y = b.point.y - a.point.y, z = b.point.z - a.point.z;
    const len = Math.hypot(x, y, z);
    a.axis = at(x / len, y / len, z / len);
    b.axis = at(x === 0 ? 0 : -x / len, y === 0 ? 0 : -y / len, z === 0 ? 0 : -z / len);
    const from = this.port(id + ".from", "from", a.point, id);
    const to = this.port(id + ".to", "to", b.point, id);
    from.axis = b.axis;
    to.axis = a.axis;
    this.network.connections.push({ aPortId: a.id, bPortId: from.id }, { aPortId: to.id, bPortId: b.id });
    const pipe: PortNetwork["pipes"][number] = { id, fromPortId: from.id, toPortId: to.id, sizeIn, service };
    if (service !== "dry-vent") pipe.drainFlow = [from.id, to.id];
    this.network.pipes.push(pipe);
    return pipe;
  }
}

// The synthetic job uses the public search boundary directly. Only expose
// endpoints, fixture demands, framing and site constraints. Never pass a wye,
// takeoff, waypoint, vent choice, topology order or accepted result to search.
export function deriveJob(network: PortNetwork, site: Lane3Site, material: Material) {
  const point = (id: string) => ({ ...network.ports.find(p => p.id === id)!.point });
  const { terminals } = network;
  const fixtures = network.fixtures.map(f => {
    if (f.kind === "other") throw Error("Unknown fixture");
    return {
      id: f.id, kind: f.kind, drainOutlet: point(f.drainPortId), floodRimElevationIn: f.floodRimElevationIn,
      sizeIn: 2, outlet: site.fixtureOutlets[f.id],
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
  return {
    fixtures, mainDrainStart: point(terminals.upstreamDrainPortId!),
    mainDrainTerminal: { point: point(terminals.drainPortId), sizeIn: 3 },
    ventStackTerminal: point(terminals.airPortId), material, site: structuredClone(site),
  } satisfies Omit<PortNetworkSearchInput, "maxBoxes" | "maxTopologies" | "coarseStepIn">;
}

function blankSite(): Lane3Site {
  return { members: [], openings: [], constraints: defaultConstraints(), washerBoxes: [],
    fixtureOutlets: {}, fixtureOutletPoints: {}, pipeClearanceIn: 0.25, holeClearanceIn: 0.125 };
}

function finish(name: string, material: Material, p: Plant, site: Lane3Site) {
  for (const f of p.network.fixtures) {
    site.fixtureOutlets[f.id] = f.kind === "shower" ? "floor" : "wall";
    site.fixtureOutletPoints![f.id] = { ...p.network.ports.find(v => v.id === f.drainPortId)!.point };
  }
  return { name, network: p.network, job: deriveJob(p.network, site, material) };
}

// Unframed pre-trapped lavatory outlets feeding a common main. Alternate
// the sides. Only the first has a dry takeoff in the witness.
function bank(name: string, material: Material, offsets: number[]) {
  const p = new Plant();
  const main = (x: number) => at(x, 12 - x / 48, 30);
  let previous = p.port("source", "drain", main(0));
  const start = offsets.length === 1 ? 30 : 20;
  const sites = offsets.map((_, i) => start + 12 * i);
  offsets.forEach((offset, i) => {
    const id = offsets.length === 1 ? "lav" : "lav-" + (offsets.length - i);
    const x = sites[i];
    const [up, down, side] = p.fit("join-" + id, "wye", main(x), ["run-in", "run-out", "branch-in"]);
    p.pipe("main." + i, previous, up, 3, i ? "wet-vent" : "drain");
    previous = down;
    const along = (d: number) => at(x - Math.abs(d), main(x).y + Math.SQRT2 * Math.abs(d) / 48, 30 - d);
    const lav = p.port(id + ".outlet", "drain", along(offset), id);
    let air = side;
    if (!i) {
      const [inlet, outlet, vent] = p.fit("tap", "vent-takeoff", along(offset / 2), ["drain-in", "drain-out", "vent"]);
      p.pipe("arm", lav, inlet, 2);
      p.pipe("branch", outlet, side, 2, offsets.length > 1 ? "wet-vent" : "drain");
      p.pipe("rise", vent, p.port("stack", "air", { ...vent.point, y: 72 }), 1.5, "dry-vent");
      air = vent;
    } else {
      p.pipe("arm-" + id, lav, side, 2);
    }
    p.network.fixtures.push({ id, kind: "lavatory", type: "lavatory", drainPortId: lav.id,
      airPortId: air.id, ventMode: i ? "wet" : "dry", floodRimElevationIn: 32 });
  });
  const end = offsets.length === 1 ? 48 : sites.at(-1)! + 10;
  p.pipe("main.tail", previous, p.port("sink", "drain", main(end)), 3);
  return finish(name, material, p, blankSite());
}

type Pipe = PortNetwork["pipes"][number];
function member(site: Lane3Site, id: string, kind: Lane3Site["members"][number]["kind"],
  min: PortPoint, max: PortPoint, depthIn: number, thicknessIn = 1.5) {
  const m = { id, kind, label: id, box: { min, max }, depthIn, thicknessIn, bearing: false, engineered: false };
  site.members.push(m);
  return (pipe: Pipe, center: PortPoint, axis: "x" | "y", diameterIn: number) => {
    const hole = { id: "hole-" + id + "-" + pipe.id, memberId: id, memberKind: kind, memberIndex: 0,
      center, axis, diameterIn, status: "existing" as const };
    site.openings.push(hole);
    (pipe.penetrations ??= []).push({ memberId: id, openingId: hole.id });
    return hole;
  };
}

function framed(name: string, material: Material, layout: "floor" | "wall" | "bracket") {
  const p = new Plant(), site = blankSite();
  const floor = layout === "floor";
  const main = (x: number) => at(x, -5 - x / 48, 30);
  const x = floor ? 30 : 40;
  const along = (d: number) => at(x - d, main(x).y + Math.SQRT2 * d / 48, 30 - d);
  const [up, down, side] = p.fit("join", "wye", main(x), ["run-in", "run-out", "branch-in"]);
  const lead = p.pipe("main.lead", p.port("source", "drain", main(0)), up, 3);
  p.pipe("main.tail", down, p.port("sink", "drain", main(x + 12)), 3);
  const deck = member(site, "deck", "subfloor", at(0,-0.75,0), at(54,0,60), 0.75, 0.75);
  const tap = floor ? along(8) : at(16, 24 - 6 / 48, 14);
  const [inlet, outlet, vent] = p.fit("tap", "vent-takeoff", tap, ["drain-in", "drain-out", "vent"]);
  const rise = p.pipe("rise", vent, p.port("stack", "air", { ...tap, y: 72 }), 1.5, "dry-vent");
  const id = floor ? "shower" : "lav";
  const fixture = p.port(id + ".outlet", "drain", floor ? at(14,0,14) : at(10,24,14), id);
  p.network.fixtures.push({ id, kind: floor ? "shower" : "lavatory", type: id, drainPortId: fixture.id,
    airPortId: vent.id, ventMode: "dry", floodRimElevationIn: floor ? 6 : 32 });
  if (floor) {
    const [a,b] = p.fit("trap", "p-trap", along(16), ["in","out"]);
    const drop = p.pipe("drop", fixture, a, 2);
    p.pipe("arm", b, inlet, 2);
    p.pipe("branch", outlet, side, 2);
    deck(drop, at(14,-0.375,14), "y", 2.5);
    deck(rise, at(tap.x,-0.375,tap.z), "y", 2);
  } else {
    site.wallAlong = "x";
    const [a,b] = p.fit("turn", "elbow", at(24,24 - 14/48,14), ["in","out"]);
    const [c,d] = p.fit("sweep", "elbow", along(16), ["in","out"]);
    p.pipe("arm", fixture, inlet, 2);
    p.pipe("wall", outlet, a, 2);
    const drop = p.pipe("drop", b, c, 2);
    p.pipe("branch", d, side, 2);
    deck(drop, at(24,-0.375,14), "y", 2.5);
    const plate = member(site, "plate-bottom", "plate", at(4,0,12.25), at(31,1.5,15.75), 3.5);
    plate(drop, at(24,0.75,14), "y", 2.5);
    for (const s of [5,29]) member(site, "stud-" + s, "stud", at(s-0.75,1.5,12.25), at(s+0.75,70,15.75), 3.5);
    const depth = layout === "bracket" ? 9.25 : 11.25;
    const joist = member(site, "joist", "joist", at(7.25,-0.75-depth,0), at(8.75,-0.75,60), depth);
    const old = joist(lead, main(8), "x", layout === "bracket" ? 2.5 : 3.75);
    if (layout === "bracket") {
      const large = { ...old, id: "large", diameterIn: 3.75, status: "proposed" as const };
      p.network.proposedOpenings = [large];
      p.network.modifications = [{ id: "bracket", memberId: old.memberId, openingId: large.id,
        replacesOpeningId: old.id, kind: "bracketed-enlarge-hole", tier: 1, amountIn: 1.25, cost: 106,
        yellowLabel: "metal-bracket" }];
      lead.penetrations![0].openingId = large.id;
    }
  }
  return finish(name, material, p, site);
}

export const cases = () => [
  bank("lav-abs", "ABS", [16]),
  bank("lav-pvc", "PVC", [20]),
  bank("opposed-abs", "ABS", [14, -12]),
  bank("bank-abs", "ABS", [14, -12, 10, -14]),
  bank("bank-pvc", "PVC", [16, -14, 12, -10]),
  framed("floor-abs", "ABS", "floor"),
  framed("wall-pvc", "PVC", "wall"),
  framed("bracket-pvc", "PVC", "bracket"),
];
