// Issue #24. Hand-placed fitting centers in world inches, independent of the search.
// Build pipe/port pairs from the endpoints so moving a fitting moves both mates.
import { writeFileSync } from "node:fs";
import { auditFittingSpace } from "../src/lane3/fitting-space";
import { BASE_WEIGHTS as cost } from "../src/cost";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork, type PortNetwork, type PortPoint, type NetworkFitting } from "../src/lane3/port-network-checker";
import { parseLane3RouteText } from "../src/lane3/route-load";
import { type SavedRoute } from "../src/lane3/saved-route";
import type { Lane3Modification, Lane3Opening } from "../src/lane3/site";
import bathroom from "../tests/fixtures/thomas-bathroom-2026-12-08.json";

const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
const site = adapted.site;
const trial = { ...site, constraints: { ...site.constraints, allowBumpOut: true } };
const n: SavedRoute & { proposedOpenings: Lane3Opening[], modifications: Lane3Modification[] } = {
  terminals: { drainPortId: "main.terminal", upstreamDrainPortId: "main.source", airPortId: "stack.terminal" },
  ports: [], fixtures: [], pipes: [], fittings: [], connections: [], proposedOpenings: [], modifications: [],
};
const point = (x: number, y: number, z: number) => ({ x, y, z });
function end(id: string, componentId: string, role: string, at: PortPoint) {
  const port = { id, componentId, role, point: at, axis: point(0, 0, 0) };
  n.ports.push(port);
  return port;
}
type End = ReturnType<typeof end>;
function fitting(id: string, type: NetworkFitting["type"], at: PortPoint, roles: string[]) {
  const ends = roles.map(role => end(id + "." + role, id, role,
    role === "vent" ? { ...at, y: at.y + 0.125 } : at));
  n.fittings.push({ id, type, ports: ends.map(p => ({ portId: p.id, role: p.role })) });
  return ends;
}
const elbow = (id: string, at: PortPoint) => fitting(id, "elbow", at, ["in", "out"]);
const wye = (id: string, at: PortPoint) => fitting(id, "wye", at, ["run-in", "run-out", "branch-in"]);
function fixture(i: number, kind: PortNetwork["fixtures"][number]["kind"], rim: number, air: End, at?: PortPoint) {
  const id = "fixture-" + i;
  const original = site.fixtureOutletPoints![id];
  const port = end(id + ".outlet", id, "drain", at ?? original);
  n.fixtures.push({ id, type: kind, kind, drainPortId: port.id, airPortId: air.id,
    ventMode: air.role === "vent" ? "dry" : "wet", floodRimElevationIn: rim,
    flexIn: site.fixtureFlexIn![id], originalDrainPoint: original });
  if (at) n.modifications.push({ id: "move-" + id, kind: "move-outlet", tier: 1, amountIn: Math.abs(at.x - original.x),
    cost: cost.bump, fixtureId: id, from: original, to: at });
  return port;
}
function pipe(id: string, a: End, b: End, sizeIn = 2, use: "air" | "shared" | "drain" = "drain") {
  const dx = b.point.x - a.point.x, dy = b.point.y - a.point.y, dz = b.point.z - a.point.z;
  const len = Math.hypot(dx, dy, dz);
  a.axis = point(dx / len, dy / len, dz / len);
  b.axis = point(-dx / len, -dy / len, -dz / len);
  const from = end(id + ".from", id, "from", a.point);
  const to = end(id + ".to", id, "to", b.point);
  from.axis = b.axis;
  to.axis = a.axis;
  n.connections.push({ aPortId: a.id, bPortId: from.id }, { aPortId: to.id, bPortId: b.id });
  const penetrations: NonNullable<PortNetwork["pipes"][number]["penetrations"]> = [];
  n.pipes.push({ id, fromPortId: from.id, toPortId: to.id, sizeIn, penetrations,
    service: use === "air" ? "dry-vent" : "drain",
    drainFlow: use === "air" ? undefined : [from.id, to.id], supplementalVent: use === "shared" ? true : undefined });
  return (opening: Lane3Opening) => {
    penetrations.push({ memberId: opening.memberId, openingId: opening.id });
    if (opening.status === "proposed") n.proposedOpenings.push(opening);
  };
}
type Bore = ReturnType<typeof pipe>;
function existing(id: string) {
  const o = site.openings.find(o => o.id === id);
  if (!o) throw new Error(id);
  return o;
}
function enlarge(bore: Bore, id: string, y: number, diameterIn: number) {
  const original = existing(id);
  const amountIn = diameterIn - original.diameterIn;
  const bracket = original.memberKind === "joist" &&
    diameterIn > site.members.find(m => m.id === original.memberId)!.depthIn / 3;
  const openingId = "larger-" + id;
  bore({ ...original, id: openingId, center: { ...original.center, y }, diameterIn, status: "proposed" });
  n.modifications.push({ id: "mod-" + openingId, kind: bracket ? "bracketed-enlarge-hole" : "enlarge-hole",
    tier: 1, memberId: original.memberId, amountIn, cost: amountIn * cost.reframe + (bracket ? cost.stud : 0),
    yellowLabel: bracket ? "metal-bracket" : undefined, replacesOpeningId: id, openingId });
}

// Work upstream at 1/4 inch per foot from the fixed main.
const main = (z: number) => point(54, -6 - (z - 72) / 48, z);
const back = (p: PortPoint, x: number, z: number) => point(x, p.y + Math.hypot(x - p.x, z - p.z) / 48, z);
const wcStation = main(79), washerStation = main(87);
const wcMain = wye("wc-main", wcStation), washMain = wye("washer-main", washerStation);
pipe("main.upstream", end("main.source", "main-source", "drain", main(72)), wcMain[0], 3);
pipe("main.between", wcMain[1], washMain[0], 3);
pipe("main.downstream", washMain[1], end("main.terminal", "main-terminal", "drain", main(216)), 3);

const wcReturn = back(wcStation, 49, 74);
const wcJunction = back(wcReturn, 49, 34.75);
const wcWye = wye("wc-wet", wcJunction);
const turn = elbow("wc-return", wcReturn);
pipe("wc-collector", wcWye[1], turn[0], 3);
pipe("wc-approach", turn[1], wcMain[2], 3);
const wcOffset = back(wcJunction, 49, 16 + 5 / Math.tan(Math.PI / 8));
const closetBend = elbow("closet-bend", back(wcOffset, 54, 16));
const offset = elbow("wc-offset", wcOffset);
// The PVC long sweep hub would intrude into the 3.625" floor outlet.
// Keep the flange center and price an enlargement around the 3.931" hub.
const wcDrop = pipe("drop.fixture-2", fixture(2, "water-closet", 15, wcWye[0]), closetBend[0], 3);
enlarge(wcDrop, "floor-outlet-fixture-2", -0.375, 4.125);
pipe("wc-arm-1", closetBend[1], offset[0], 3);
pipe("wc-arm-2", offset[1], wcWye[0], 3);

// Straight shower arm at the original z=30. The lav joins between joists 5 and 4.
const sharedBend = back(wcJunction, 53.75, 30);
const shared = elbow("shared-bend", sharedBend);
const lavJoin = back(sharedBend, 68.5, 30);
const lavWye = wye("lav-wet", lavJoin);
pipe("shared-return", shared[1], wcWye[2], 2, "shared");
const crossing = pipe("shared-crossing", lavWye[1], shared[0], 2, "shared");
enlarge(crossing, "hole-4", -5.125, 2.875);
const trap = fitting("shower-trap", "p-trap", back(lavJoin, 96, 30), ["in", "out"]);
pipe("drop.fixture-4", fixture(4, "shower", 6, lavWye[0]), trap[0])(existing("floor-outlet-fixture-4"));
const shower = pipe("shower-arm", trap[1], lavWye[0]);
enlarge(shower, "hole-2", -4.8125, 3.5);
enlarge(shower, "hole-3", -4.9375, 3.25);

function floorBores(add: Bore, x: number) {
  for (const memberId of ["plate-bottom", "subfloor"]) {
    const member = site.members.find(m => m.id === memberId)!;
    const openingId = memberId + "-" + x;
    add({ id: openingId, memberId, memberIndex: 0, memberKind: member.kind, axis: "y", diameterIn: 2.5,
      center: point(x, (member.box.min.y + member.box.max.y) / 2, 1.75), status: "proposed" });
    n.modifications.push({ id: "mod-" + openingId, memberId, openingId, amountIn: 2.5, cost: cost.stud,
      kind: memberId === "subfloor" ? "subfloor-bore" : "plate-bore", tier: 1 });
  }
}
function stud(add: Bore, index: number, y: (x: number) => number, air: boolean, sister = true) {
  const memberId = "stud-" + index;
  const diameterIn = air ? 2 : 2.5;
  const ids = [];
  for (const shift of sister ? [0, 1.5] : [0]) {
    const member = shift ? memberId + ":sister:positive" : memberId;
    const id = (air ? "vent-" : "arm-") + member;
    const x = 16 * (index - 1) + shift;
    add({ id, memberId: member, memberKind: "stud", memberIndex: index, diameterIn,
      axis: "x", center: point(x, y(x), 1.75), status: "proposed" });
    ids.push(id);
  }
  const paired = n.modifications.find(m => m.memberId === memberId && m.kind === "stud-sister");
  if (paired) {
    paired.openingIds!.push(...ids);
    paired.cost += cost.stud;
  } else {
    n.modifications.push({ id: "mod-" + memberId, tier: 1, cost: cost.stud, openingId: ids[0],
      memberId, openingIds: ids, kind: sister ? "stud-sister" : "stud-bore",
      amountIn: sister ? 1.5 : diameterIn, sisterSide: sister ? 1 : undefined });
  }
}

// Each wall fixture gets a graded arm before its dry takeoff. Both headers
// grade back from the common tee to the takeoffs, above the higher flood rim.
const tee = fitting("stack-tee", "tee", point(52, 50, 1.75), ["run-in", "run-out", "branch-in"]);
function wallRun(lav: boolean, sourceX: number, teeX: number, x: number, join: PortPoint, branch: End) {
  const i = lav ? 1 : 3;
  const label = lav ? "lav" : "washer";
  const drainY = (at: number) => 24 - (at - sourceX) / 48;
  const takeoff = fitting(label + "-tee", "vent-takeoff", point(teeX, drainY(teeX), 1.75),
    ["drain-in", "drain-out", "vent"]);
  const source = fixture(i, lav ? "lavatory" : "clothes-washer", lav ? 31 : 42, takeoff[2],
    lav ? point(sourceX, 24, 1.75) : undefined);
  const top = elbow(label + "-top", point(x, drainY(x), 1.75));
  const use = lav ? "shared" : "drain";
  const arm = pipe(label + "-arm", source, takeoff[0]);
  const run = pipe(label + "-run", takeoff[1], top[0], 2, use);
  stud(lav ? arm : run, lav ? 5 : 3, drainY, false);
  const approach = back(join, x, join.z - Math.abs(join.x - x));
  const base = elbow(label + "-base", back(approach, x, 1.75));
  const bend = elbow(label + "-bend", approach);
  floorBores(pipe("drop.fixture-" + i, top[1], base[0], 2, use), x);
  pipe(label + "-underfloor", base[1], bend[0], 2, use);
  pipe(label + "-return", bend[1], branch, 2, use);
  const headerY = (at: number) => 50 - Math.abs(at - 52) / 48;
  const corner = elbow(label + "-header-bend", point(teeX, headerY(teeX), 1.75));
  pipe("dry-rise.fixture-" + i, takeoff[2], corner[0], 1.5, "air");
  const header = pipe(label + "-header", corner[1], tee[lav ? 1 : 0], 1.5, "air");
  stud(header, lav ? 5 : 3, headerY, true);
  if (!lav) stud(header, 4, headerY, true, false);
}
wallRun(true, 61, 68, 72.75, lavJoin, lavWye[2]);
wallRun(false, 24, 29, 45.75, washerStation, washMain[2]);
const startJog = elbow("stack-offset", point(52, 56, 1.75));
const endJog = elbow("stack-elbow", point(52, 56 + 1.75 / Math.tan(Math.PI / 8), 0));
pipe("stack-lead", tee[2], startJog[0], 2, "air");
pipe("stack-jog", startJog[1], endJog[0], 2, "air");
const stackRise = pipe("stack-rise", endJog[1], end("stack.terminal", "stack", "air", point(52, 96.05, 0)), 2, "air");
for (const plate of ["plate-top-1", "plate-top-2"]) stackRise(existing("existing-stack:" + plate));
n.modifications.push({ id: "stack-chase", kind: "bump-out", tier: 1, yellowLabel: "wall-bump-out",
  amountIn: 3.5, from: point(49, 0, -3.5), to: point(55, 98, 3.5), cost: cost.bump });

const text = JSON.stringify({
  title: "Issue 24 • hand-built yellow chase trial • rejected",
  coordinateNotes: [
    "Measured site with only allowBumpOut enabled. The original stack center is fixed at z=0.",
    "Fitting centers and openings are proposed, in world inches. The lavatory uses its 3-inch allowance.",
    "The WC trap-arm fall fails. This trial is not for construction.",
  ],
  network: n, siteOverride: trial,
}, null, 2) + "\n";
const loaded = parseLane3RouteText(text);
if (!loaded.checkerNetwork || !loaded.siteOverride) throw new Error(loaded.conversionError ?? "Missing trial site");
for (const material of ["ABS", "PVC"] as const) {
  const result = checkPortNetwork(loaded.checkerNetwork, loaded.siteOverride, material);
  const audit = auditFittingSpace(loaded.checkerNetwork, loaded.siteOverride, material);
  console.log(material, result.status, {
    violations: result.violations, needsReview: result.needsReview.length, warnings: result.warnings.length,
    unsupported: result.unsupportedRules, fittingBlockers: audit.blockers,
    modificationCost: n.modifications.reduce((sum, m) => sum + m.cost, 0),
  });
}
writeFileSync("findings/issue24/yellow-chase.json", text);
