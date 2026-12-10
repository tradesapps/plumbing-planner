import { BASE_WEIGHTS } from "../cost";
import { catalogTrap, family, holeDiameter, hubOutsideDiameter, PIPE_OD, sizeRow } from "../data/fittings";
import { classifySegment, joistClearBand } from "../envelope";
import { buildMembers, joistCenters, joistThickness, perpAxis, studCenters, wallThickness, wallTopIn } from "../framing";
import { branchOutOf, commitEntryRoll, hostIsHorizontal, orientBranch, pitchEntry } from "../dwv/orient";
import { crossings, segmentSkew } from "../dwv/square";
import { dist, len, segmentProximity, sub, v } from "../geom";
import { cavityCenterZ, freshJoistBores, gradeOntoExistingHoles, newJoistBoresAllowed, segmentUsesExistingHole, type FreshJoistBore } from "../openings";
import { dfuFor, UPC_703_2, UPC_TRAP_ARM } from "../rules";
import type { FixtureKind, FixtureMarker, FixtureSpec, Nominal, PlannerProblem, Project, RouteMove, RunSpec, Vec3 } from "../types";
import { buildLaneGraph, insertVentHeight, studBayName, type LaneEdge, type LaneGraph, type LaneNode } from "./graph";
import { clearsBodies, searchLane, type PipeBody } from "./search";

export interface LaneFixture {
  fixtureId: string;
  name: string;
  kind: FixtureKind;
  outlet: "wall" | "floor";
  at: Vec3;
  floodRimIn: number;
  drainSize: Nominal;
  ventSize: Nominal;
  allowJoist: boolean;
}

interface Draft {
  x: number;
  y: number;
  z: number;
  level: "joist" | "wall" | "stack" | "room";
  hole: boolean;
  nodeId?: string;
}

interface Placed {
  id: string;
  name: string;
  size: Nominal;
  service: "drain" | "vent";
  nodes: string[];
  points: Vec3[];
  /** Where this vent leaves the drain. The trap arm is measured to here. */
  ventTie?: Vec3;
  /** Why the branch rolled to 22.5° instead of 45°. */
  entryLimit?: string;
}

export interface LaneResult {
  runs: RunSpec[];
  fixtures: FixtureSpec[];
  guides: { label: string; points: Vec3[] }[];
  moves: RouteMove[];
  report: Project["lane"];
  problems: PlannerProblem[];
  markers: FixtureMarker[];
}

const MAX_ROUNDS = 6;

/** Route every fixture on the lane graph. The classic router is not called. */
export function routeLane(project: Project, incoming: LaneFixture[]): LaneResult {
  drainHost.clear();
  drainHoles.clear();
  routeRefusal.clear();
  const fixtures = incoming.map((fixture) => ({ ...fixture }));
  for (const fixture of fixtures) fixture.drainSize = sizeForHorizontalDfu(fixture.drainSize, dfuFor(fixture.kind, "private").dfu);
  // The lavatory drain is the wet vent for the closet and the shower. Its barrel is at least 2".
  // A dry closet is an explicit alternative: the lavatory still wet-vents the tub or shower.
  const wet = wetVentPlan(fixtures);
  if (project.routeOptions?.wcVent === "dry" && wet) {
    const closet = fixtures.find((fixture) => fixture.kind === "water-closet");
    if (closet) wet.served.delete(closet.fixtureId);
  }
  if (wet && wet.lav.drainSize < wetBarrel(wet.dfu)) wet.lav.drainSize = wetBarrel(wet.dfu);
  const wetBase = wet ? new Set(wet.served) : undefined;
  const graph = buildLaneGraph(
    project,
    fixtures.map((fixture) => ({ at: fixture.at, outlet: fixture.outlet, size: fixture.drainSize, floodRimIn: fixture.floodRimIn })),
  );
  const order = fixtures.slice().sort((a, b) => rank(a.kind) - rank(b.kind) || b.floodRimIn - a.floodRimIn);
  const allowStud = project.constraints?.allowStudPenetrations !== false;
  const penalties = new Map<string, number>();
  const banned = new Map<string, Set<string>>();
  const ripups: string[] = [];
  const broken: string[] = [];
  let iterations = 0;
  let roundBroken: string[] = [];
  let bestRound: { drains: Placed[]; arms: Placed[]; vents: Placed[]; problems: PlannerProblem[]; broken: string[]; score: number } | undefined;
  let drains: Placed[] = [];
  let arms: Placed[] = [];
  let vents: Placed[] = [];
  let lastProblems: PlannerProblem[] = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    iterations = round + 1;
    roundBroken = [];
    const usage = new Map<string, number>();
    drains = [];
    arms = [];
    vents = [];
    lastProblems = [];
    routeRefusal.clear();
    if (wet && wetBase) wet.served = new Set(wetBase);
    const yAt = new Map<string, number>();
    const occupied = new Set<string>();
    const bodies = pipeBodies(project.runs.filter((run) => run.existing || run.id === "main-drain" || run.id === "air-stack"));
    for (const fixture of order) {
      const blockX = fixtures.filter((item) => item.outlet === "wall" && item.fixtureId !== fixture.fixtureId).map((item) => item.at.x);
      let placed = routeDrain(
        project,
        graph,
        fixture,
        drains,
        penalties,
        occupied,
        banned.get(fixture.fixtureId) ?? new Set(),
        allowStud,
        yAt,
        bodies,
        blockX,
      );
      // A searched path that shares the closet's lane is not a route. Tie in the wall instead.
      if (placed?.conflict && fixture.outlet === "wall") {
        const tied = wallBayTie(project, fixture, drains, blockX);
        if (tied) {
          routeRefusal.delete(fixture.fixtureId);
          placed = tied;
        }
      }
      if (!placed && fixture.outlet === "wall") {
        const tied = wallBayTie(project, fixture, drains, blockX) ?? wallArmTie(project, fixture, drains);
        if (tied) {
          routeRefusal.delete(fixture.fixtureId);
          placed = tied;
        }
      }
      if (!placed && !routeRefusal.has(fixture.fixtureId)) {
        const fb = fallbackDrain(project, fixture, drains);
        const fbClears = fb ? polylineClears(fb.placed.points, PIPE_OD[fixture.drainSize] / 2, bodies, project.pipeClearanceIn) : false;
        const fbBores = fb ? freshJoistBores(project, fb.placed.points, fixture.drainSize) : [];
        if (fb && fbClears && !fbBores.length) placed = fb;
        else if (!routeRefusal.has(fixture.fixtureId)) {
          routeRefusal.set(
            fixture.fixtureId,
            `${fixture.name} has no valid route. The wall run cannot reach an existing drain without a new joist bore or sharing a lane.`,
          );
        }
      }
      if (!placed) {
        const reason =
          routeRefusal.get(fixture.fixtureId) ??
          `${fixture.name} has no valid route. The joist bays, the wall lanes, and the drop below the wall were all blocked.`;
        lastProblems.push({
          id: `${fixture.fixtureId}:lane`,
          severity: "fail",
          fixtureId: fixture.fixtureId,
          sectionId: "fixtures",
          message: reason,
        });
        if (!ripups.includes(reason)) ripups.push(reason);
        // A hard refusal does not get another pass. Penalizing lanes would only push a legal run onto a new bore.
        if (!routeRefusal.has(fixture.fixtureId)) roundBroken.push(reason);
        continue;
      }
        if (placed.broken) {
        roundBroken.push(placed.broken);
        const keepsHole = placed.broken.includes("cannot stay in the hole");
        const note = keepsHole
          ? `${fixture.name} keeps the existing holes at 0.200 in/ft; 1/4 in/ft does not fit`
          : `${fixture.name} ripped up: ${placed.broken}`;
        if (!ripups.includes(note)) ripups.push(note);
        const end = placed.placed.nodes[placed.placed.nodes.length - 1];
        for (const edge of placed.edges) {
          const a = graph.nodes.get(edge.a);
          const b = graph.nodes.get(edge.b);
          if (a?.level !== "wall" && b?.level !== "wall" && edge.studs === 0) continue;
          penalties.set(edge.id, (penalties.get(edge.id) ?? 0) + 80);
        }
        // The hole-slope break is kept so negotiation still runs. Banning the tie is not:
        // the along-joist lanes are closed, so that tie is the only way onto the 3" main.
        if (!placed.tooLong && !keepsHole && end) {
          const mine = banned.get(fixture.fixtureId) ?? new Set<string>();
          const host = drains.find((run) => run.nodes.includes(end));
          const cutoff = host ? host.nodes.indexOf(end) : -1;
          const upstream = host && cutoff >= 0 ? host.nodes.slice(0, cutoff + 1) : [end];
          // The main is the drain's datum. Banning it sends the run to the far end of the building.
          const ids = upstream.filter((id) => !graph.nodes.get(id)?.onMain);
          for (const id of ids) mine.add(id);
          if (ids.length) banned.set(fixture.fixtureId, mine);
        }
      }
      if ("conflict" in placed && placed.conflict) {
        roundBroken.push(`${fixture.name} crosses a pipe already placed`);
        for (const edge of placed.edges) penalties.set(edge.id, (penalties.get(edge.id) ?? 0) + 160);
      }
      for (const edge of placed.edges) {
        usage.set(edge.id, (usage.get(edge.id) ?? 0) + 1);
        occupied.add(edge.id);
      }
      bodies.push(...pipeBodies([placed.placed]));
      drains.push(placed.placed);
    }
    for (const drain of drains) {
      for (let i = 1; i < drain.points.length; i++) {
        const a = drain.points[i - 1];
        const b = drain.points[i];
        if (Math.abs(b.y - a.y) < 4 || Math.hypot(b.x - a.x, b.z - a.z) > 1) continue;
        const top = Math.max(a.y, b.y);
        if (top < 10 || Math.abs((a.z + b.z) / 2 - graph.cavityZ) > 1.2) continue;
        insertVentHeight(graph, project, top + 3.5);
      }
    }
    const stackX = project.runs.find((run) => run.id === "air-stack")?.points[0]?.x ?? project.stack.alongIn;
    const ceilingY = wallTopIn(project) - 12;
    // A wet-vented tub whose own drain is longer than its trap arm needs a dry vent.
    // The arm is measured to the end of that drain, so a far fixture cannot stay on the lavatory.
    // The lavatory is the wet vent. Without its drain the closet and the shower have no vent at all.
    if (wet && !drains.some((drain) => drain.id === `${wet.lav.fixtureId}-drain`)) wet.served.clear();
    if (wet) {
      for (const id of [...wet.served]) {
        const fixture = fixtures.find((item) => item.fixtureId === id);
        const drain = drains.find((item) => item.id === `${id}-drain`);
        if (!fixture || !drain || fixture.kind === "water-closet") continue;
        const max = UPC_TRAP_ARM.maxIn[drain.size] ?? 60;
        let length = 0;
        for (let i = 1; i < drain.points.length; i++) length += dist(drain.points[i - 1], drain.points[i]);
        const weir = drain.points.length ? stationOf(drain.points, { id: "weir", level: "wall", bay: "", x: trapWeir(drain.points).x, y: trapWeir(drain.points).y, z: trapWeir(drain.points).z }) : 0;
        const arm = length - (Number.isFinite(weir) ? weir : 0);
        if (arm > max) wet.served.delete(id);
      }
    }
    // A wet-vented closet or shower has no dry riser. The vents that remain start nearest the stack.
    const merge = false;
    const ventOrder = order
      .filter((fixture) => !wet?.served.has(fixture.fixtureId))
      .sort((a, b) => {
        const gap = Math.abs(a.at.x - stackX) - Math.abs(b.at.x - stackX);
        return (merge ? -gap : gap) || b.floodRimIn - a.floodRimIn;
      });
    for (const fixture of ventOrder) {
      const drain = drains.find((item) => item.id === `${fixture.fixtureId}-drain`);
      if (!drain) continue;
      const placed =
        (fixture.kind === "water-closet" && project.routeOptions?.wcVent === "dry"
          ? closetDryVent(project, fixture, drain)
          : undefined) ??
        routeVent(project, graph, fixture, drain, vents, penalties, occupied, allowStud, ventBodies(drains, arms, vents, drain), merge) ??
        fallbackVent(project, fixture, drain, vents);
      if (!placed) {
        lastProblems.push({
          id: `${fixture.fixtureId}:vent`,
          severity: "fail",
          fixtureId: fixture.fixtureId,
          sectionId: "fixtures",
          message: `${fixture.name} has no vent path to the stack. A rise in the stack bay and a horizontal above the flood rim were both unavailable.`,
        });
        ripups.push(`${fixture.name} had no vent path`);
        continue;
      }
      if ("conflict" in placed && placed.conflict) {
        roundBroken.push(`${fixture.name} vent crosses a pipe already placed`);
        for (const edge of placed.edges) penalties.set(edge.id, (penalties.get(edge.id) ?? 0) + 160);
      }
      for (const edge of placed.edges) {
        usage.set(edge.id, (usage.get(edge.id) ?? 0) + 1);
        occupied.add(edge.id);
      }
      if (placed.arm) {
        bodies.push(...pipeBodies([placed.arm]));
        arms.push(placed.arm);
      }
      bodies.push(...pipeBodies([placed.placed]));
      vents.push(placed.placed);
    }
    if (project.routeOptions?.group === "one-stack") {
      let band = ceilingY;
      for (const vent of vents) {
        vent.points = liftVent(vent.points, band);
        band -= 8;
      }
    }
    if (project.routeOptions?.shareDrains === false) separateLavatory(drains, project);
    const crowded = [...usage.entries()].filter(([, count]) => count > 1);
    const lavVent = wet ? vents.some((vent) => vent.id === `${wet.lav.fixtureId}-vent`) : false;
    const covered = lavVent && wet ? wet.served : new Set<string>();
    const needsDry = order.filter((fixture) => !covered.has(fixture.fixtureId));
    const score = drains.length * 10 + vents.length;
    if (!bestRound || score > bestRound.score) {
      bestRound = {
        drains: drains.map(copyPlaced),
        arms: arms.map(copyPlaced),
        vents: vents.map(copyPlaced),
        problems: lastProblems.map((problem) => ({ ...problem })),
        broken: [...roundBroken],
        score,
      };
    }
    const refused = order.filter((fixture) => routeRefusal.has(fixture.fixtureId)).length;
    const missing =
      order.length -
      refused -
      drains.length +
      needsDry.filter((fixture) => drains.some((item) => item.id === `${fixture.fixtureId}-drain`)).length -
      vents.length;
    broken.splice(0, broken.length, ...roundBroken);
    if (!crowded.length && missing <= 0 && !roundBroken.length) break;
    if (round === MAX_ROUNDS - 1) break;
    for (const [id, count] of crowded) {
      penalties.set(id, (penalties.get(id) ?? 0) + 40 * (count - 1));
      ripups.push(`lane ${id} carried ${count} pipes`);
    }
    if (!crowded.length && missing > 0) {
      for (const [id, count] of usage) if (count > 0) penalties.set(id, (penalties.get(id) ?? 0) + 25);
    }
  }
  // A later pass can miss a fixture the earlier pass connected when penalties reorder the search.
  // Keep the pass that connected more. A weight set must not drop a fixture the base weights reached.
  if (bestRound && bestRound.score > drains.length * 10 + vents.length) {
    drains = bestRound.drains;
    arms = bestRound.arms;
    vents = bestRound.vents;
    lastProblems = bestRound.problems;
    broken.splice(0, broken.length, ...bestRound.broken);
  }

  extendExistingVent(project, vents);
  const runs = [...drains, ...arms, ...vents].map(toRun);
  const lavVentId = wet && vents.some((vent) => vent.id === `${wet.lav.fixtureId}-vent`) ? `${wet.lav.fixtureId}-vent` : undefined;
  const specs = order.map((fixture) => specFor(fixture, drains, vents, wet && lavVentId && wet.served.has(fixture.fixtureId) ? lavVentId : undefined));
  const deviations = wet && lavVentId ? wetVentNotes(wet, drains) : [];
  const usedHoles = [...new Set(drains.flatMap((drain) => drainHoles.get(drain.id) ?? []))];
  const ties = vents.map((vent) => {
    const end = vent.points[vent.points.length - 1];
    return { name: vent.name, heightIn: round1(end?.y ?? 0), bay: studBayName(project, end?.x ?? 0) };
  });
  const wyes = drains.flatMap((drain) => {
    const host = drainHost.get(drain.id);
    if (!host) return [];
    const end = drain.points[drain.points.length - 1];
    const prev = drain.points[drain.points.length - 2];
    const hostRun = drains.find((item) => item.name === host);
    const axis =
      hostRun && hostRun.points.length > 1 ? sub(hostRun.points[hostRun.points.length - 1], hostRun.points[0]) : { x: 0, y: 0, z: 1 };
    const roll = prev && len(sub(end, prev)) > 0.2 ? orientBranch(axis, branchOutOf(sub(end, prev)), { branchDeg: 45, branchIn: 0, runUpIn: 0, runDownIn: 0 }, "drain") : undefined;
    return [
      {
        host,
        branch: drain.name,
        x: round1(end.x),
        y: round1(end.y),
        z: round1(end.z),
        rollDeg: roll?.rollDeg,
        hostAxis: roll?.hostAxis,
        branchDir: roll?.branchDir,
      },
    ];
  });
  const guides = order
    .filter((fixture) => fixture.outlet === "wall")
    .map((fixture) => {
      const drain = drains.find((item) => item.id === `${fixture.fixtureId}-drain`);
      const end = drain?.points[0] ?? fixture.at;
      return { label: "stub-out (trap later)", points: [fixture.at, end] };
    });
  return {
    runs,
    fixtures: specs.filter((item): item is FixtureSpec => Boolean(item)),
    guides,
    moves: [
      {
        id: "lane",
        label: "Lane router",
        why: `${iterations} negotiation pass${iterations === 1 ? "" : "es"}. ${ripups.length ? ripups.slice(0, 6).join("; ") : "No lane was over capacity, and no run was ripped up."}`,
      },
    ],
    report: { iterations, ripups, holes: usedHoles, ties, wyes, broken: [...new Set([...broken, ...routeRefusal.values()])] },
    problems: [...lastProblems, ...deviations],
    markers: lastProblems.filter((problem) => problem.fixtureId).map((problem) => ({
      fixtureId: problem.fixtureId as string,
      at: order.find((fixture) => fixture.fixtureId === problem.fixtureId)?.at ?? v(0, 0, 0),
    })),
  };
}

const drainHost = new Map<string, string>();
const drainHoles = new Map<string, string[]>();
/** Fixture id to the reason its drain was refused. A new joist bore is not a fallback. */
const routeRefusal = new Map<string, string>();

function joistRefusal(name: string, bores: FreshJoistBore[]): string {
  const bare = bores.filter((bore) => !bore.holeId);
  if (bare.length) {
    const list = bare.map((bore) => `joist ${bore.index}`).join(" and ");
    return `${name} has no valid route. No existing hole in ${list} within reach at a grade that falls toward the tie.`;
  }
  const detail = bores
    .map((bore) => `joist ${bore.index} (${bore.holeId} is ${bore.missIn?.toFixed(2) ?? "?"}" off the tie grade)`)
    .join("; ");
  return `${name} has no valid route. A grade through ${detail} would have to climb toward the tie. The holes stay, and a new joist bore is not allowed.`;
}

/** UPC 908. A 2" wet vent holds up to 4 DFU in this model; past that the barrel is 3". */
function wetBarrel(dfu: number): Nominal {
  return (dfu > 4 ? 3 : 2) as Nominal;
}

/** Smallest size that can carry the fixture's DFU on a horizontal drain, and never smaller than the fixture's own size. */
function sizeForHorizontalDfu(size: Nominal, dfu: number): Nominal {
  const sizes: Nominal[] = [1.25, 1.5, 2, 3, 4];
  for (const next of sizes) {
    if (PIPE_OD[next] + 1e-6 < PIPE_OD[size]) continue;
    if ((UPC_703_2.horizontalDfu[next] ?? 0) >= dfu) return next;
  }
  return size;
}

/**
 * The lavatory drain wet-vents the closet and the shower. The load on the barrel is the
 * lavatory plus the tub or shower. The closet's own drain stays 3" and is not part of that load.
 */
function wetVentPlan(fixtures: LaneFixture[]): { lav: LaneFixture; served: Set<string>; dfu: number; names: string[] } | null {
  const lav = fixtures.find((fixture) => fixture.kind === "lavatory");
  const closet = fixtures.find((fixture) => fixture.kind === "water-closet");
  if (!lav || !closet) return null;
  const partners = fixtures.filter((fixture) => fixture.kind === "shower" || fixture.kind === "bathtub");
  const served = new Set([closet.fixtureId, ...partners.map((fixture) => fixture.fixtureId)]);
  const dfu = dfuFor(lav.kind, "private").dfu + partners.reduce((sum, fixture) => sum + dfuFor(fixture.kind, "private").dfu, 0);
  return { lav, served, dfu, names: [closet.name, ...partners.map((fixture) => fixture.name)] };
}

function wetVentNotes(
  wet: { lav: LaneFixture; dfu: number; names: string[] },
  drains: Placed[],
): PlannerProblem[] {
  const notes: PlannerProblem[] = [];
  const cap = UPC_703_2.horizontalDfu[wetBarrel(wet.dfu)];
  const step = 4;
  notes.push({
    id: "wet-vent:908",
    severity: "deviation",
    fixtureId: wet.lav.fixtureId,
    sectionId: "fixtures",
    message: `${wet.lav.name} wet-vents ${wet.names.join(" and ")} under UPC 908. The barrel is ${wetBarrel(wet.dfu)}". Those fixtures put ${wet.dfu} DFU on it, ${step - wet.dfu} DFU under the ${step} DFU step where the barrel goes to 3", and ${cap - wet.dfu} DFU under the ${cap} DFU a ${wetBarrel(wet.dfu)}" horizontal drain can carry.`,
  });
  // A washer on the lavatory's own pipe would be the 908.2.5 deviation. Tying the closet's 3" drain is ordinary drainage; the washer keeps its dry vent.
  for (const drain of drains) {
    const host = drainHost.get(drain.id) ?? "";
    if (!/washer/i.test(drain.name) || !/lavatory/i.test(host)) continue;
    notes.push({
      id: `deviation:908.2.5:${drain.id}`,
      severity: "deviation",
      sectionId: "fixtures",
      message: `${drain.name} discharges on the lavatory wet vent. UPC 908.2.5 allows only bathroom-group fixtures on that horizontal branch. The washer keeps its own dry vent.`,
    });
  }
  return notes;
}

function copyPlaced(run: Placed): Placed {
  return { ...run, nodes: [...run.nodes], points: run.points.map((point) => v(point.x, point.y, point.z)) };
}

function rank(kind: FixtureKind): number {
  if (kind === "water-closet") return 0;
  if (kind === "shower" || kind === "bathtub") return 1;
  return 2;
}

/** Every placed pipe except the drain this vent leaves. The takeoff is a fitting, not a clash. */
function ventBodies(drains: Placed[], arms: Placed[], vents: Placed[], own: Placed): PipeBody[] {
  return pipeBodies([...drains.filter((run) => run.id !== own.id), ...arms, ...vents]);
}

function barrelBodies(runs: { points: Vec3[]; size: Nominal }[]): PipeBody[] {
  const out: PipeBody[] = [];
  for (const run of runs) {
    const radius = PIPE_OD[run.size] / 2;
    for (let i = 1; i < run.points.length; i++) out.push({ a: run.points[i - 1], b: run.points[i], radius });
  }
  return out;
}

function pipeBodies(runs: { points: Vec3[]; size: Nominal }[]): PipeBody[] {
  const out = barrelBodies(runs);
  for (const run of runs) out.push(...hubBodies(run.points, run.size));
  return out;
}

/** Hub-sized stubs at fittings. The barrel check alone lets a later pipe clip the hub. */
function hubBodies(points: Vec3[], size: Nominal): PipeBody[] {
  if (points.length < 2) return [];
  const hub = hubOutsideDiameter(size) / 2;
  const reach = 2.75;
  const out: PipeBody[] = [];
  const add = (from: Vec3, toward: Vec3) => {
    const len = dist(from, toward);
    const step = Math.min(reach, len);
    if (step < 0.4) return;
    out.push({
      a: from,
      b: v(from.x + ((toward.x - from.x) / len) * step, from.y + ((toward.y - from.y) / len) * step, from.z + ((toward.z - from.z) / len) * step),
      radius: hub,
    });
  };
  add(points[0], points[1]);
  add(points[points.length - 1], points[points.length - 2]);
  for (let i = 1; i < points.length - 1; i++) {
    if (!fittingTurn(points[i - 1], points[i], points[i + 1])) continue;
    add(points[i], points[i - 1]);
    add(points[i], points[i + 1]);
  }
  return out;
}

function fittingTurn(a: Vec3, b: Vec3, c: Vec3): boolean {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = c.z - b.z;
  const lab = Math.hypot(abx, aby, abz);
  const lbc = Math.hypot(bcx, bcy, bcz);
  if (lab < 0.3 || lbc < 0.3) return false;
  return (abx * bcx + aby * bcy + abz * bcz) / (lab * lbc) < 0.92;
}

function polylineClears(points: Vec3[], radius: number, bodies: PipeBody[], clearance: number): boolean {
  for (let i = 1; i < points.length; i++) {
    if (!clearsBodies(points[i - 1], points[i], radius, bodies, clearance)) return false;
  }
  return true;
}

function snapOnto(points: Vec3[], host: Vec3[]): void {
  if (!points.length || host.length < 2) return;
  const end = points[points.length - 1];
  let best = end;
  let gap = Infinity;
  for (let i = 1; i < host.length; i++) {
    const prox = segmentProximity(host[i - 1], host[i], end, end);
    if (prox.gap < gap) {
      gap = prox.gap;
      best = prox.pointA;
    }
  }
  if (gap < 3) points[points.length - 1] = v(best.x, best.y, best.z);
}

/** The joist run from the plate back to the drain, falling toward the drain. */
function gradeArm(joist: Draft[], drain: Placed): { points: Vec3[]; high: number } {
  const takeoff = closestOn(drain.points, joist[0]);
  let total = 0;
  const walked = [0];
  for (let i = 1; i < joist.length; i++) {
    total += Math.hypot(joist[i].x - joist[i - 1].x, joist[i].z - joist[i - 1].z);
    walked.push(total);
  }
  const high = takeoff.y + (0.25 * total) / 12;
  const points: Vec3[] = [];
  for (let i = joist.length - 1; i >= 0; i--) {
    const y = high - (0.25 * (total - walked[i])) / 12;
    points.push(v(joist[i].x, y, joist[i].z));
  }
  if (points.length) points[points.length - 1] = v(takeoff.x, takeoff.y, takeoff.z);
  return { points, high };
}

/**
 * The riser is offset from the drain so its hub clears the stack. A square jog there is a 2" leg,
 * too short for the long-sweep that turns up into the wall. Run straight out of the drain, then a
 * 45, then a horizontal long enough for that long-sweep, then the riser.
 */
function setBackArm(points: Vec3[], cavityZ: number, stackX: number): Vec3[] {
  if (points.length < 2) return points;
  const rise = points[0];
  const drain = points[points.length - 1];
  if (Math.abs(rise.z - cavityZ) > 0.4 || Math.abs(rise.x - drain.x) < 1.2) return points;
  if (Math.abs(rise.x - stackX) < 2.2) return points;
  const dir = Math.sign(drain.z - rise.z) || 1;
  const dx = Math.abs(rise.x - drain.x);
  const leg = 3.5;
  const cornerZ = rise.z + dir * leg;
  const bendZ = cornerZ + dir * dx;
  if ((drain.z - bendZ) * dir < 1) return points;
  const raw = [rise, v(rise.x, rise.y, cornerZ), v(drain.x, rise.y, bendZ), drain];
  let total = 0;
  const walked = [0];
  for (let i = 1; i < raw.length; i++) {
    total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    walked.push(total);
  }
  return raw.map((point, index) => v(point.x, drain.y + (0.25 * (total - walked[index])) / 12, point.z));
}

function closestOn(points: Vec3[], at: { x: number; y: number; z: number }): Vec3 {
  let best = points[0] ?? v(at.x, at.y, at.z);
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const prox = segmentProximity(points[i - 1], points[i], v(at.x, at.y, at.z), v(at.x, at.y, at.z));
    if (prox.gap < gap) {
      gap = prox.gap;
      best = prox.pointA;
    }
  }
  return best;
}

function routeDrain(
  project: Project,
  graph: LaneGraph,
  fixture: LaneFixture,
  placed: Placed[],
  penalties: Map<string, number>,
  occupied: Set<string>,
  banned: Set<string>,
  allowStud: boolean,
  yAt: Map<string, number>,
  bodies: PipeBody[],
  blockX: number[] = [],
  skip: Set<string> = new Set(),
): { placed: Placed; edges: LaneEdge[]; broken?: string; tooLong?: boolean; conflict?: boolean; nodePoint: Map<string, number> } | null {
  const start = fixture.outlet === "floor" ? joistStart(project, graph, fixture.at) : wallStart(graph, fixture.at);
  if (!start) return null;
  const goals = new Set<string>();
  const owner = new Map<string, string>();
  for (const node of graph.nodes.values()) {
    if (node.onMain) {
      goals.add(node.id);
      owner.set(node.id, "main drain");
    }
  }
  for (const run of placed) {
    if (run.service !== "drain" || run.size < fixture.drainSize) continue;
    for (const id of run.nodes) {
      // The main is the host where a branch ties onto it. Owning that node as the branch
      // makes the next fixture roll into the branch instead of the main.
      if (owner.get(id) === "main drain") continue;
      goals.add(id);
      owner.set(id, run.name);
    }
  }
  for (const id of banned) goals.delete(id);
  for (const id of skip) goals.delete(id);
  goals.delete(start.id);
  const members = buildMembers(project);
  const path = searchLane(graph, start.id, {
    service: "drain",
    size: fixture.drainSize,
    holeClearance: project.holeClearanceIn,
    // A new joist bore is not a cost. searchLane drops any edge whose joists are not already drilled
    // when this is false. The job switch wins over a fixture set to "allow". An existing hole stays a portal.
    allowJoist: newJoistBoresAllowed(project, fixture.allowJoist),
    allowStud,
    allowWall: fixture.outlet === "wall",
    penalties,
    occupied,
    extra: [],
    goals,
    bodies,
    clearance: project.pipeClearanceIn,
    weights: project.costWeights ?? BASE_WEIGHTS,
    mainLineX: graph.mainX,
    // A wall fixture cannot cross a joist, so it may run one bay out to the pipe that can.
    // A floor drain first crosses to the main's lane. When that lane is already a drain it
    // cannot roll into, the retry may run the z from the outlet to the main on a parallel lane.
    alongJoistIn:
      fixture.outlet === "wall"
        ? 32
        : skip.size
          ? 18
          : 0,
    skew: (a, b) => segmentSkew(project, a, b, members, true),
  });
  if (!path) {
    if (skip.size) {
      routeRefusal.set(
        fixture.fixtureId,
        `${fixture.name} has no valid route. It cannot roll into the drain already in this bay, and no other host is in reach at a grade that falls toward the tie.`,
      );
    }
    return null;
  }
  // Stop at the first pipe already in the floor. Riding along it draws a second pipe in the same holes.
  let meet = path.nodes.length - 1;
  for (let i = 1; i < path.nodes.length; i++) {
    if (owner.has(path.nodes[i].id)) {
      meet = i;
      break;
    }
  }
  if (meet < path.nodes.length - 1) {
    path.nodes = path.nodes.slice(0, meet + 1);
    path.edges = path.edges.slice(0, meet);
  }
  const drafts = expand(path.nodes, path.edges, "drain", graph.floorTop, studCenters(project.wall), PIPE_OD[fixture.drainSize] / 2);
  const end = path.nodes[path.nodes.length - 1];
  const tieY = end.mainY ?? yAt.get(end.id) ?? end.y ?? project.floor.topIn - 5;
  const solved = assignJoist(project, drafts, tieY, fixture.drainSize);
  slopeWall(drafts);
  for (const point of drafts) {
    if (!point.nodeId) continue;
    const node = graph.nodes.get(point.nodeId);
    if (node) node.y = point.y;
  }
  const withStub = stub(project, fixture, drafts, placed.map((run) => run.points), blockX);
  const points = fillet(clean(withStub.map((point) => v(point.x, point.y, point.z))), false, joistCenters(project.floor));
  const hostRun = placed.find((run) => run.name === owner.get(end.id));
  const hostPoints = hostRun?.points ?? (end.onMain ? project.runs.find((run) => run.id === "main-drain")?.points : undefined);
  if (hostPoints) snapOnto(points, hostPoints);
  const shaped = legalizePath(points.map((point) => v(point.x, point.y, point.z)));
  points.length = 0;
  points.push(...shaped);
  enforceWallSlope(points);
  pullHubsOffStuds(project, points, fixture.drainSize);
  pullHubsOffTightHoles(project, points, fixture.drainSize);
  avoidStack(project, points, fixture.drainSize, false);
  // An eighth here. A quarter would lift the pipe above the fall a 22.5° roll needs.
  steepenFlat(project, points, 0.125);
  if (!newJoistBoresAllowed(project, fixture.allowJoist)) {
    const graded = gradeOntoExistingHoles(project, points, fixture.drainSize);
    if (!graded) {
      const bores = freshJoistBores(project, points, fixture.drainSize);
      routeRefusal.set(
        fixture.fixtureId,
        bores.length
          ? joistRefusal(fixture.name, bores)
          : `${fixture.name} has no valid route. The existing holes are below the tie, so the run would have to climb.`,
      );
      return null;
    }
    const fresh = freshJoistBores(project, graded, fixture.drainSize);
    if (fresh.length) {
      routeRefusal.set(fixture.fixtureId, joistRefusal(fixture.name, fresh));
      return null;
    }
    points.length = 0;
    points.push(...graded);
  }
  let entryLimit: string | undefined;
  const tie = points[points.length - 1];
  const mainPoints = project.runs.find((run) => run.id === "main-drain")?.points;
  const hostLine =
    (hostPoints && tie && hostIsHorizontal(hostPoints, tie) ? hostPoints : undefined) ??
    placed.map((run) => run.points).find((line) => tie && hostIsHorizontal(line, tie) && line.some((point, index) => index > 0 && segmentProximity(line[index - 1], point, tie, tie).gap < 1.6)) ??
    (mainPoints && tie && hostIsHorizontal(mainPoints, tie) && mainPoints.some((point, index) => index > 0 && segmentProximity(mainPoints[index - 1], point, tie, tie).gap < 1.6) ? mainPoints : undefined);
  if (hostLine && tie) {
    const ceiling = project.floor.topIn - PIPE_OD[fixture.drainSize] / 2 - 1;
    const pins = (project.existingHoles ?? []).map((hole) => hole.center);
    const held = points.map((point) => v(point.x, point.y, point.z));
    const restore = () => {
      points.length = 0;
      points.push(...held.map((point) => v(point.x, point.y, point.z)));
    };
    // Landing on the host is the wye, not a clash. A new joist bore is the hard limit on the roll.
    // A square roll wins when one fits. An angled roll stays when it is the only one that clears the bore.
    const bores = () => !newJoistBoresAllowed(project, fixture.allowJoist) && freshJoistBores(project, points, fixture.drainSize).length > 0;
    const offSquare = () => crossings(project, points, members).some((item) => item.reason === "angle");
    const fit = { material: project.material, size: fixture.drainSize };
    const attempt = (deg: 45 | 22.5) => {
      restore();
      const pitched = pitchEntry(points, ceiling, pins, deg, fit);
      if (!pitched || pitched.rollDeg < 22.5 || bores()) return undefined;
      return pitched;
    };
    const steep = attempt(45);
    const steepOff = Boolean(steep) && offSquare();
    let shallow: ReturnType<typeof attempt> = undefined;
    let chosen = steep && !steepOff ? steep : undefined;
    if (!chosen) {
      shallow = attempt(22.5);
      const shallowOff = Boolean(shallow) && offSquare();
      if (shallow && !shallowOff) chosen = shallow;
      else if (steep) chosen = steep;
      else chosen = shallow;
    }
    if (!chosen && hostLine !== mainPoints) {
      restore();
      // The meeting point can be lifted inside the joist until a 22.5° leg fits.
      // Sliding along the host instead draws a second pipe through the host's holes.
      const band = joistClearBand(project, fixture.drainSize);
      const prev = points[points.length - 2];
      const end = points[points.length - 1];
      const leg = sizeRow("sixteenth-bend", String(fixture.drainSize), project.material)?.centerToEnd ?? 1.6;
      const needY = end && prev ? end.y + Math.max(leg, 3.2) * Math.tan((22.5 * Math.PI) / 180) : 0;
      if (band && prev && end && needY <= band.high - 0.1 && needY > prev.y + 0.05) {
        const prior = points[points.length - 3];
        const capped = prior && prior.y > prev.y ? Math.min(needY, prior.y - 0.05) : needY;
        if (capped > prev.y + 0.15) {
          prev.y = capped;
          held.length = 0;
          held.push(...points.map((point) => v(point.x, point.y, point.z)));
          const lifted = attempt(22.5);
          if (lifted) chosen = shallow = lifted;
          else restore();
        }
      }
    }
    if (!chosen && hostLine !== mainPoints) {
      restore();
      if (slideDownstream(points, hostLine)) {
        held.length = 0;
        held.push(...points.map((point) => v(point.x, point.y, point.z)));
        const pitched = attempt(22.5);
        if (pitched) chosen = shallow = pitched;
        else restore();
      }
    }
    if (!chosen) {
      restore();
      const named = placed.find((run) => run.points === hostLine)?.name ?? (hostLine === mainPoints ? "the main drain" : undefined);
      const hostName = named ?? owner.get(end.id) ?? "the horizontal drain";
      const hostRun = placed.find((run) => run.name === hostName);
      if (hostRun && hostName !== "main drain" && skip.size < 80) {
        const next = new Set(skip);
        for (const id of hostRun.nodes) if (!graph.nodes.get(id)?.onMain) next.add(id);
        if (next.size > skip.size) {
          return routeDrain(project, graph, fixture, placed, penalties, occupied, banned, allowStud, yAt, bodies, blockX, next);
        }
      }
      routeRefusal.set(
        fixture.fixtureId,
        `${fixture.name} has no valid route. The branch would enter ${hostName} below 22.5° above horizontal, and the bay does not have the fall for a 22.5° roll.`,
      );
      return null;
    }
    if (chosen === shallow) {
      attempt(22.5);
      entryLimit = steepOff
        ? "A 45° roll would cross framing off square, so the branch is rolled 22.5° in the bay."
        : (chosen.why ?? "A 45° roll does not fit between this pipe and the host, so the branch is rolled 22.5°.");
    } else {
      attempt(45);
      if (chosen.rollDeg < 45) entryLimit = chosen.why ?? "A 45° roll does not fit in this bay, so the branch is rolled 22.5°.";
    }
  }
  clearPlateEdge(project, points, fixture.drainSize);
  dropSpikes(project, points, fixture.drainSize);
  dropReversals(points);
  squareStubs(points);
  absorbShallowKink(points);
  avoidStack(project, points, fixture.drainSize, false);
  // The roll legs stay. Earlier flat runs on 2" come up to a quarter.
  steepenFlat(project, points, fixture.drainSize >= 3 ? 0.125 : 0.25, 2, fixture.drainSize);
  gradeRollApproach(project, points, fixture.drainSize);
  if (hostLine) easeOffHostDrop(project, points, fixture.drainSize, hostLine);
  const conflict = !polylineClears(points, PIPE_OD[fixture.drainSize] / 2, bodies, project.pipeClearanceIn);
  const id = `${fixture.fixtureId}-drain`;
  const nodePoint = new Map<string, number>();
  path.nodes.forEach((node, index) => nodePoint.set(node.id, index));
  const holes = passedHoles(project, points, fixture.drainSize);
  drainHoles.set(id, holes);
  const host = owner.get(end.id);
  if (host) drainHost.set(id, host);
  for (const point of withStub) if (point.nodeId && Number.isFinite(point.y)) yAt.set(point.nodeId, point.y);
  for (const node of path.nodes) if (!yAt.has(node.id)) yAt.set(node.id, tieY);
  return {
    placed: {
      id,
      name: `${fixture.name} drain`,
      size: fixture.drainSize,
      service: "drain",
      nodes: path.nodes.map((node) => node.id),
      points,
      entryLimit,
    },
    edges: path.edges,
    broken: solved.broken,
    tooLong: solved.tooLong,
    conflict,
    nodePoint,
  };
}

/**
 * The vent leaves a drain vertex and rises in the cavity before it changes z.
 * A takeoff that only passes near the drain is two pipes crossing at the tee.
 */
function anchorVent(fixture: LaneFixture, drain: Vec3[], points: Vec3[]): void {
  if (points.length < 2) return;
  const tee = fixture.kind === "clothes-washer" ? trapTakeoff(drain) : highTee(drain, fixture.at.y);
  const rise = Math.max(fixture.floodRimIn + 6, tee.y);
  const x0 = points[0].x;
  const z0 = points[0].z;
  let end = 0;
  while (end < points.length && Math.abs(points[end].x - x0) < 0.45 && Math.abs(points[end].z - z0) < 0.45) end++;
  if (end < 2 && Math.hypot(x0 - tee.x, z0 - tee.z) > 1) {
    const rebuilt = [v(tee.x, tee.y, tee.z), v(tee.x, rise, tee.z)];
    for (const point of points) {
      if (point.y + 0.2 < rise && point !== points[points.length - 1]) continue;
      const y = Math.max(point.y, rise);
      const last = rebuilt[rebuilt.length - 1];
      if (Math.abs(point.x - last.x) > 0.4 && Math.abs(point.z - last.z) > 0.4) rebuilt.push(v(point.x, y, last.z));
      rebuilt.push(v(point.x, y, point.z));
    }
    points.length = 0;
    points.push(...clean(rebuilt));
    return;
  }
  for (let i = 0; i < end; i++) points[i] = v(tee.x, i === 0 ? tee.y : points[i].y, tee.z);
  if (points[end - 1] && points[end - 1].y < rise - 0.4) {
    points.splice(end, 0, v(tee.x, rise, tee.z));
    end += 1;
  }
  const next = points[end];
  if (next && Math.abs(next.z - tee.z) > 0.4 && Math.abs(next.x - tee.x) > 0.4) {
    points.splice(end, 0, v(next.x, Math.max(next.y, rise), tee.z));
  }
}

/**
 * The vent leaves the trap arm, at the top of the drop, and rises from there.
 * Joining the low drain at its own level is a flat takeoff.
 */
function raiseTakeoff(fixture: LaneFixture, drain: Placed, points: Vec3[], ceilingY?: number): Vec3[] {
  if (fixture.outlet !== "wall" || points.length < 2) return points;
  const tee = fixture.kind === "clothes-washer" ? trapTakeoff(drain.points) : highTee(drain.points, fixture.at.y);
  if (fixture.kind !== "clothes-washer" && tee.y + 1 < fixture.at.y) return points;
  const minY = Math.max(ceilingY ?? 0, fixture.floodRimIn + 6, tee.y);
  let cut = points.length - 1;
  for (let i = 0; i < points.length; i++) {
    if (points[i].y + 0.3 >= minY) {
      cut = i;
      break;
    }
  }
  const toward = forwardOf(points.slice(cut), v(tee.x, minY, tee.z));
  const head: Vec3[] = [v(tee.x, tee.y, tee.z), v(tee.x, minY, tee.z)];
  const next = toward[0];
  if (next && Math.hypot(next.x - tee.x, next.z - tee.z) > 0.6) head.push(v(next.x, Math.max(next.y, minY), next.z));
  return fillet(clean([...head, ...toward]), true);
}

/** Drop vertices that run away from the direction the rest of the pipe already took. */
function forwardOf(points: Vec3[], origin: Vec3): Vec3[] {
  if (points.length < 2) return points;
  const end = points[points.length - 1];
  const dir = Math.sign(end.x - origin.x) || 0;
  if (dir === 0) return points;
  const out: Vec3[] = [];
  let x = origin.x;
  for (const point of points) {
    if ((point.x - x) * dir < -0.8) continue;
    out.push(point);
    if ((point.x - x) * dir > 0) x = point.x;
  }
  return out.length ? out : points;
}

function routeVent(
  project: Project,
  graph: LaneGraph,
  fixture: LaneFixture,
  drain: Placed,
  vents: Placed[],
  penalties: Map<string, number>,
  occupied: Set<string>,
  allowStud: boolean,
  bodies: PipeBody[],
  merge = false,
  ceilingY?: number,
): { placed: Placed; edges: LaneEdge[]; arm?: Placed; conflict?: boolean } | null {
  const takeoffs = legalTakeoffs(graph, fixture, drain);
  if (!takeoffs.length) return null;
  const extra: LaneEdge[] = [];
  for (const takeoff of takeoffs) {
    extra.push({
      id: `src:${takeoff.id}`,
      a: "vent-src",
      b: takeoff.id,
      axis: "y",
      length: 0.2,
      kind: "along",
      joists: 0,
      studs: 0,
      portals: [],
      service: "vent",
    });
  }
  const minY = ceilingY ?? fixture.floodRimIn + 6;
  const goals = new Set<string>();
  for (const node of graph.nodes.values()) {
    if (node.level === "stack" && (node.y ?? 0) + 0.2 >= minY) goals.add(node.id);
  }
  // Join a vent that is already high enough. A lower line would put this fixture's dry vent under its flood rim.
  for (const vent of vents) {
    for (const id of vent.nodes) {
      const node = graph.nodes.get(id);
      if (!node || node.level === "joist" || (node.y ?? 0) + 0.2 < minY) continue;
      goals.add(id);
    }
  }
  // One stack tie: a later vent joins the vent that is already up, instead of opening its own tie.
  if (merge && vents.length) {
    for (const id of [...goals]) if (graph.nodes.get(id)?.level === "stack") goals.delete(id);
  }
  const ventMembers = buildMembers(project);
  const path = searchLane(graph, "vent-src", {
    service: "vent",
    size: fixture.ventSize,
    holeClearance: project.holeClearanceIn,
    allowJoist: false,
    allowStud,
    allowWall: true,
    penalties,
    occupied,
    extra,
    goals,
    minHorizontalY: minY,
    stackTiePenalty: vents.length ? (project.costWeights ?? BASE_WEIGHTS).stackTie : 0,
    weights: project.costWeights ?? BASE_WEIGHTS,
    approachWall: true,
    bodies,
    clearance: project.pipeClearanceIn,
    skew: (a, b) => segmentSkew(project, a, b, ventMembers, true),
  });
  if (!path) return null;
  const nodes = path.nodes.filter((node) => node.id !== "vent-src");
  const edges = path.edges.filter((edge) => nodes.some((node) => node.id === edge.a) && nodes.some((node) => node.id === edge.b));
  const stack = project.runs.find((run) => run.id === "air-stack");
  const drafts = expand(nodes, edges, "vent", graph.floorTop, studCenters(project.wall), PIPE_OD[fixture.ventSize] / 2, {
    x: stack?.points[0]?.x ?? graph.stackX,
    z: stack?.points[0]?.z ?? graph.stackZ,
    radius: PIPE_OD[(stack?.size as Nominal) ?? 2] / 2,
    clearance: project.pipeClearanceIn,
  });
  const split = drafts.findIndex((draft, index) => index > 0 && drafts[index - 1].level === "joist" && draft.level !== "joist");
  let arm: Placed | undefined;
  let ventDrafts = drafts;
  if (split > 0) {
    const joist = drafts.slice(0, split);
    const graded = gradeArm(joist, drain);
    const armPoints = fillet(setBackArm(graded.points, graph.cavityZ, graph.stackX), false);
    // A wall fixture rises at the trap arm. The joist approach would be a second pipe beside its own drain.
    if (fixture.outlet !== "wall" && armPoints.length >= 2) {
      const end = armPoints[armPoints.length - 1];
      const prev = armPoints[armPoints.length - 2];
      const plan = Math.hypot(end.x - prev.x, end.z - prev.z);
      const rise = plan > 0.2 ? (Math.atan2(prev.y - end.y, plan) * 180) / Math.PI : 90;
      // A vent arm is a drain branch. A flat entry into a horizontal drain is not emitted.
      if (rise < 22.5 && hostIsHorizontal(drain.points, end)) {
        const ceiling = project.floor.topIn - PIPE_OD[fixture.ventSize] / 2 - 1;
        const pins = (project.existingHoles ?? []).map((hole) => hole.center);
        const pitched = commitEntryRoll(armPoints, ceiling, pins, undefined, { material: project.material, size: fixture.ventSize });
        if (!pitched || pitched.rollDeg < 22.5) armPoints.length = 0;
      }
      if (armPoints.length >= 2) {
        arm = {
          id: `${fixture.fixtureId}-arm`,
          name: `${fixture.name} vent arm`,
          size: fixture.ventSize,
          service: "drain",
          nodes: joist.map((point) => point.nodeId).filter((id): id is string => Boolean(id)),
          points: armPoints,
        };
      }
    }
    ventDrafts = drafts.slice(split - 1);
    if (ventDrafts[0] && armPoints.length && fixture.outlet !== "wall") ventDrafts[0].y = armPoints[0].y;
  } else {
    const origin = drafts[0];
    if (origin && origin.level === "wall") {
      let top = origin.y;
      for (const point of drain.points) {
        if (Math.abs(point.x - origin.x) > 0.5 || Math.abs(point.z - origin.z) > 0.5) continue;
        if (point.y > top) top = point.y;
      }
      for (const draft of drafts) {
        if (Math.abs(draft.x - origin.x) > 0.5 || Math.abs(draft.z - origin.z) > 0.5) break;
        if (draft.y < top - 0.2) draft.y = top;
      }
    }
  }
  const raised = raiseTakeoff(fixture, drain, fillet(clean(ventDrafts.map((point) => v(point.x, point.y, point.z))), true), ceilingY);
  const points = legalizePath(raised);
  pullHubsOffStuds(project, points, fixture.ventSize);
  if (fixture.outlet === "wall") anchorVent(fixture, drain.points, points);
  finishVent(project, points, fixture.ventSize);
  if (points.length < 2) return null;
  const armBodies = arm ? pipeBodies([arm]) : [];
  const conflict =
    !polylineClears(points, PIPE_OD[fixture.ventSize] / 2, [...bodies, ...armBodies], project.pipeClearanceIn) ||
    (arm ? !polylineClears(arm.points, PIPE_OD[fixture.ventSize] / 2, bodies, project.pipeClearanceIn) : false);
  return {
    placed: {
      id: `${fixture.fixtureId}-vent`,
      name: `${fixture.name} vent`,
      size: fixture.ventSize,
      service: "vent",
      nodes: nodes.map((node) => node.id),
      points,
      ventTie: arm ? arm.points[arm.points.length - 1] : points[0],
    },
    edges,
    arm,
    conflict,
  };
}

function joistStart(project: Project, graph: LaneGraph, at: Vec3): LaneNode | undefined {
  const centers = joistCenters(project.floor);
  let best: LaneNode | undefined;
  let score = Infinity;
  for (const node of graph.nodes.values()) {
    if (node.level !== "joist" || Math.abs(node.z - at.z) > 0.6) continue;
    const dx = Math.abs(node.x - at.x);
    if (dx > 14) continue;
    const wood = centers.reduce((gap, center) => Math.min(gap, Math.abs(node.x - center)), Infinity);
    const here = dx - Math.min(wood, 8) * 0.8;
    if (here < score) {
      score = here;
      best = node;
    }
  }
  return best ?? closest(graph, "joist", at.x, at.z, graph.stackX);
}

function wallStart(graph: LaneGraph, at: Vec3): LaneNode | undefined {
  return closest(graph, "wall", at.x, graph.cavityZ, graph.stackX, graph.drainHeight);
}

function closest(graph: LaneGraph, level: LaneNode["level"], x: number, z: number, biasX: number, y?: number): LaneNode | undefined {
  let best: LaneNode | undefined;
  let score = Infinity;
  for (const node of graph.nodes.values()) {
    if (node.level !== level) continue;
    if (y !== undefined && node.y !== undefined && Math.abs(node.y - y) > 0.6) continue;
    const d = Math.hypot(node.x - x, node.z - z) + Math.abs(node.x - biasX) * 0.002;
    if (d < score) {
      score = d;
      best = node;
    }
  }
  return best;
}

function expand(
  nodes: LaneNode[],
  edges: LaneEdge[],
  service: "drain" | "vent",
  floorTop: number,
  studs: number[] = [],
  pipeRadius = 1,
  stack?: { x: number; z: number; radius: number; clearance: number },
): Draft[] {
  const drafts: Draft[] = [];
  const push = (point: Draft) => {
    const last = drafts[drafts.length - 1];
    if (last && Math.hypot(last.x - point.x, last.y - point.y, last.z - point.z) < 0.15) {
      last.hole = last.hole || point.hole;
      last.nodeId = point.nodeId ?? last.nodeId;
      if (Number.isFinite(point.y)) last.y = point.y;
      return;
    }
    drafts.push(point);
  };
  nodes.forEach((node, index) => {
    const edge = edges[index - 1];
    if (edge?.kind === "rise" && index > 0) {
      for (const point of risePoints(nodes[index - 1], node, floorTop)) push(point);
      return;
    }
    if (node.level === "stack") {
      const prev = drafts[drafts.length - 1];
      const prevY = prev?.y ?? node.y ?? 0;
      const y = service === "vent" ? Math.max(node.y ?? prevY, prevY) : (node.y ?? prevY);
      // Rise in the cavity first. A single segment from the trap arm to the stack is a diagonal
      // that leaves the studs and cuts through the pipes already tied there.
      if (prev && y > prev.y + 0.4) push({ x: prev.x, y, z: prev.z, level: "wall", hole: false });
      const risen = drafts[drafts.length - 1];
      if (risen && Math.abs(node.x - risen.x) > 0.4) {
        const dir = Math.sign(node.x - prev.x);
        let past: number | undefined;
        if (stack) {
          // The turn into the stack sits at the hub clearance, on the stack side of any stud.
          // Pulling the corner back to the stud makes a long diagonal that the square-up runs through the stack.
          const zGap = Math.abs(prev.z - stack.z);
          const need = pipeRadius + 0.25 + stack.radius + Math.max(stack.clearance, 0.5);
          const needX = zGap >= need ? 0 : Math.sqrt(Math.max(0, need * need - zGap * zGap));
          past = node.x - dir * (needX + 0.15);
        } else {
          const crossed = studs.filter((center) => (center - prev.x) * dir > 0.2 && (node.x - center) * dir > 0.2);
          const nearest = crossed.reduce<number | undefined>((best, center) => (best === undefined || Math.abs(center - node.x) < Math.abs(best - node.x) ? center : best), undefined);
          past = nearest === undefined ? undefined : nearest + dir * (0.75 + pipeRadius + 0.3);
        }
        if (past !== undefined && (node.x - past) * dir > 0.3 && (past - prev.x) * dir > 0.2) {
          push({ x: past, y, z: prev.z, level: "wall", hole: false });
        }
      }
      push({ x: node.x, y, z: node.z, level: "stack", hole: false, nodeId: node.id });
      return;
    }
    let y = node.y ?? drafts[drafts.length - 1]?.y ?? 0;
    if (service === "vent" && drafts.length && y < drafts[drafts.length - 1].y - 0.2) y = drafts[drafts.length - 1].y;
    const prev = drafts[drafts.length - 1];
    if (prev) {
      const dx = Math.abs(node.x - prev.x);
      const dy = Math.abs(y - prev.y);
      const dz = Math.abs(node.z - prev.z);
      if ([dx > 0.4, dy > 0.4, dz > 0.4].filter(Boolean).length > 1) {
        if (dy > 0.4) push({ x: prev.x, y, z: prev.z, level: node.level, hole: false });
        if (dx > 0.4 && dz > 0.4) push({ x: node.x, y, z: prev.z, level: node.level, hole: false });
      }
    }
    push({
      x: node.x,
      y,
      z: node.z,
      level: node.level,
      hole: Boolean(edge?.portals.length),
      nodeId: node.id,
    });
  });
  return drafts;
}

/** A joist takeoff rises at 45° into the stud bay, then vertically. Any sideways move waits until that height. */
function risePoints(from: LaneNode, to: LaneNode, floorTop: number): Draft[] {
  const points: Draft[] = [];
  let x = from.x;
  let y = from.y ?? 0;
  let z = from.z;
  const targetY = Math.max(to.y ?? y, y);
  points.push({ x, y, z, level: from.level, hole: false, nodeId: from.id });
  if (Math.abs(to.z - z) > 0.8 && y < floorTop + 1) {
    if (y < floorTop + 0.4) {
      y = floorTop;
      points.push({ x, y, z, level: "room", hole: false });
    }
    const dz = Math.abs(to.z - z);
    y += dz;
    z = to.z;
    points.push({ x, y, z, level: "wall", hole: false });
  } else if (Math.abs(to.z - z) > 0.4) {
    z = to.z;
    points.push({ x, y, z, level: "wall", hole: false });
  }
  if (targetY > y + 0.3) {
    y = targetY;
    points.push({ x, y, z, level: "wall", hole: false });
  }
  points.push({ x: to.x, y, z: to.z, level: to.level, hole: false, nodeId: to.id });
  return points;
}

/** A vertical just outside the studs puts the pipe body in the plate. Drop in the cavity and jog out below it. */
function clearPlateEdge(project: Project, points: Vec3[], size: Nominal): void {
  const depth = wallThickness(project.wall);
  const face = project.wall.faceIn;
  const radius = PIPE_OD[size] / 2;
  const cavity = cavityCenterZ(project, size);
  const plate = buildMembers(project).find((member) => member.kind === "plate" && member.box.max.y < 4);
  if (!plate) return;
  const box = plate.box;
  for (let i = 1; i < points.length; i++) {
    if (i >= points.length - 1) continue;
    const a = points[i - 1];
    const b = points[i];
    if (Math.abs(b.y - a.y) < 2 && Math.abs(b.z - a.z) < 0.4) continue;
    let gap = Infinity;
    for (let s = 0; s <= 12; s++) {
      const t = s / 12;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
      const dx = p.x < box.min.x ? box.min.x - p.x : p.x > box.max.x ? p.x - box.max.x : 0;
      const dy = p.y < box.min.y ? box.min.y - p.y : p.y > box.max.y ? p.y - box.max.y : 0;
      const dz = p.z < box.min.z ? box.min.z - p.z : p.z > box.max.z ? p.z - box.max.z : 0;
      gap = Math.min(gap, Math.hypot(dx, dy, dz));
    }
    if (gap <= 0.05 || gap >= radius - 0.05) continue;
    const high = a.y >= b.y ? a : b;
    if (high.z >= face - 0.05 && high.z <= face + depth + 0.05 && Math.abs(a.z - b.z) < 0.4) continue;
    // Come into the cavity above the plate, then drop through it.
    points.splice(i, 0, v(high.x, high.y, cavity));
    const low = a.y >= b.y ? b : a;
    low.z = cavity;
    i++;
  }
}

function stub(project: Project, fixture: LaneFixture, drafts: Draft[], others: Vec3[][] = [], blockX: number[] = []): Draft[] {
  if (!drafts.length) return drafts;
  if (fixture.kind === "clothes-washer" && fixture.outlet === "wall") return washerStub(project, fixture, drafts, others, blockX);
  const first = drafts[0];
  if (fixture.outlet === "floor") {
    const drop: Draft = { x: first.x, y: 0, z: first.z, level: "room", hole: false };
    return [drop, ...drafts];
  }
  const depth = wallThickness(project.wall);
  const face = project.wall.faceIn + depth;
  const cavity = cavityCenterZ(project, fixture.drainSize);
  // A joist lane that sits outside the studs cannot be the drop. The vertical would clip the plate.
  // Drop in the cavity, under the plate, and only then step out to that lane.
  const outside = first.z < project.wall.faceIn - 0.2 || first.z > project.wall.faceIn + depth + 0.2;
  const dropZ = outside ? cavity : first.z;
  // The into-wall leg is the first trap-arm segment and the incoming leg of the turn. It has to clear both minimums.
  let roomZ = face + PIPE_OD[fixture.drainSize] / 2 + 0.25;
  if (Math.abs(roomZ - dropZ) < 4.5) roomZ = dropZ + Math.sign(roomZ - dropZ || 1) * 4.5;
  const y0 = fixture.kind === "clothes-washer" ? fixture.floodRimIn : fixture.at.y;
  const lead: Draft[] = [{ x: fixture.at.x, y: y0, z: roomZ, level: "room", hole: false }];
  let x = fixture.at.x;
  let y = y0;
  let z = roomZ;
  if (Math.abs(z - dropZ) > 0.4) {
    z = dropZ;
    lead.push({ x, y, z, level: "wall", hole: false });
  }
  // The trap arm stays at the outlet. The drop, and the vent that leaves it, are at the end of that arm.
  // A standpipe drops at the fixture. A lavatory runs across the bay first so the tee is off the stud.
  const standpipe = fixture.kind === "clothes-washer";
  if (!standpipe && Math.abs(x - first.x) > 0.4) {
    const dir = Math.sign(first.x - x) || 1;
    const reach = Math.max(Math.abs(first.x - x), 6);
    x += dir * reach;
    y -= (0.25 * reach) / 12;
    lead.push({ x, y, z, level: "wall", hole: false });
  }
  if (Math.abs(y - first.y) > 0.4) {
    y = first.y;
    lead.push({ x, y, z, level: "wall", hole: false });
  }
  if (outside && Math.abs(z - first.z) > 0.4) {
    z = first.z;
    lead.push({ x, y, z, level: "joist", hole: false });
  }
  if (Math.abs(x - first.x) > 0.4) {
    y -= (0.25 * Math.abs(first.x - x)) / 12;
    x = first.x;
    lead.push({ x, y, z, level: "wall", hole: false });
  }
  return [...lead, ...drafts];
}

/**
 * Standpipe, P-trap, trap arm, then the vent tee, then the drop.
 * The vent leaves the arm, downstream of the weir, never the standpipe.
 * UPC standpipe is 18" to 30" above the weir. The trap letters are Charlotte part 706 X.
 */
function washerStub(project: Project, fixture: LaneFixture, drafts: Draft[], others: Vec3[][] = [], blockX: number[] = []): Draft[] {
  const size = fixture.drainSize;
  const trap = catalogTrap(size, project.material);
  const span = trap?.inletToOutletFace ?? 6.6;
  const down = trap?.inletToBottom ?? 4.75;
  const back = trap?.outletToBottom ?? 2.25;
  const flood = fixture.floodRimIn;
  const stand = 24;
  const weirY = flood - stand;
  const bottomY = weirY - down;
  const outletY = weirY - (down - back);
  const face = project.wall.faceIn + wallThickness(project.wall);
  const cavity = cavityCenterZ(project, size);
  const radius = PIPE_OD[size] / 2;
  let roomZ = face + radius + 0.25;
  if (Math.abs(roomZ - cavity) < 4.5) roomZ = cavity + Math.sign(roomZ - cavity || 1) * 4.5;
  const minArm = Math.max(UPC_TRAP_ARM.minIn[size] ?? 4, 4);
  const under = drafts.find((point) => point.level === "joist" || point.y < project.floor.topIn + 0.4);
  const zone = stackZone(project, size);
  const inStack = (x: number, z = cavity) => Math.hypot(x - zone.x, z - zone.z) < zone.keep - 0.05;
  const crossesStack = (a: { x: number; z: number }, b: { x: number; z: number }) => {
    const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (inStack(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return true;
    }
    return false;
  };
  let sign = Math.sign((under?.x ?? drafts[0].x) - fixture.at.x) || 1;
  const studs = studCenters(project.wall);
  // The standpipe, the trap outlet, and the drop are vertical. Each needs 1" to the stud face.
  // A 2" trap plus that clearance is wider than one 16" bay, so the drop may sit in the next bay.
  // The drop is also the vent takeoff, so it stays outside the stack hub plus one fitting.
  const clear = 0.75 + radius + 1;
  const clearOf = (at: number) => at > 4 && at < 150 && studs.every((center) => Math.abs(center - at) >= clear);
  let standX = fixture.at.x;
  let arm = minArm;
  let placed = false;
  for (const dirSign of [sign, -sign]) {
    if (placed) break;
    for (let delta = 0; delta <= 20 && !placed; delta += 0.5) {
      for (const dir of [0, -1, 1]) {
        if (delta === 0 && dir !== 0) continue;
        const tryX = fixture.at.x + dir * delta;
        const outlet = tryX + dirSign * span;
        if (!clearOf(tryX) || !clearOf(outlet) || inStack(tryX) || inStack(outlet)) continue;
        for (let extra = minArm; extra <= 36; extra += 0.5) {
          const armX = outlet + dirSign * extra;
          if (!clearOf(armX) || inStack(armX)) continue;
          // A longer arm must not jump across the stack. The endpoint can sit just past the hub
          // while the pipe itself runs through the stack.
          if (crossesStack({ x: outlet, z: cavity }, { x: armX, z: cavity })) continue;
          standX = tryX;
          arm = extra;
          sign = dirSign;
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
  }
  const armY = outletY - (0.25 * arm) / 12;
  const head: Draft[] = [
    { x: standX, y: flood, z: roomZ, level: "room", hole: false },
    { x: standX, y: flood, z: cavity, level: "wall", hole: false },
    { x: standX, y: weirY, z: cavity, level: "wall", hole: false },
    { x: standX, y: bottomY, z: cavity, level: "wall", hole: false },
    { x: standX + sign * span, y: bottomY, z: cavity, level: "wall", hole: false },
    { x: standX + sign * span, y: outletY, z: cavity, level: "wall", hole: false },
    { x: standX + sign * (span + arm), y: armY, z: cavity, level: "wall", hole: false },
  ];
  const tee = head[head.length - 1];
  const hosts: Draft[] = [drafts[drafts.length - 1]];
  for (const run of others) {
    for (const point of run) {
      if (point.y > project.floor.topIn - 1) continue;
      hosts.push({ x: point.x, y: point.y, z: point.z, level: "joist", hole: false });
    }
  }
  hosts.sort((a, b) => Math.hypot(a.x - tee.x, a.z - cavity) - Math.hypot(b.x - tee.x, b.z - cavity));
  // The search end stays first so a fitting already on that node wins before a farther one.
  hosts.unshift(drafts[drafts.length - 1]);
  let wye: Draft[] | null = null;
  for (const roll of [45, 22.5] as const) {
    if (wye) break;
    for (const host of hosts) {
      wye = wallWye(project, standX, sign, tee, [...drafts.slice(0, -1), host], cavity, size, others, blockX, roll);
      if (wye) break;
    }
  }
  if (wye) return [...head, ...wye];
  const buried = drafts.filter((point) => point.level === "joist" || point.y < project.floor.topIn + 0.4);
  const open = buried.filter((point) => !inStack(point.x, point.z));
  const joist = open.length ? open : buried;
  const join = joist.find((point) => !crossesStack({ x: tee.x, z: cavity }, point)) ?? joist[0];
  if (!join) return [...head, ...drafts];
  const around: { x: number; z: number }[] = [];
  if (crossesStack({ x: tee.x, z: cavity }, join)) {
    const away = Math.sign(cavity - zone.z) || 1;
    let laneZ = cavity + away * zone.keep;
    for (let extra = zone.keep; extra <= zone.keep + 16; extra += 0.5) {
      const z = cavity + away * extra;
      if (!inStack(tee.x, z) && !crossesStack({ x: tee.x, z }, { x: join.x, z })) {
        laneZ = z;
        break;
      }
    }
    around.push({ x: tee.x, z: laneZ }, { x: join.x, z: laneZ });
  }
  const legs = [...around, { x: join.x, z: join.z }];
  let plan = 0;
  let prev = { x: tee.x, z: cavity };
  for (const leg of legs) {
    plan += Math.hypot(leg.x - prev.x, leg.z - prev.z);
    prev = leg;
  }
  const dropY = Math.min(tee.y - 4, join.y + (0.25 * plan) / 12);
  head.push({ x: tee.x, y: dropY, z: cavity, level: "wall", hole: false });
  let left = plan;
  prev = { x: tee.x, z: cavity };
  for (const leg of around) {
    left -= Math.hypot(leg.x - prev.x, leg.z - prev.z);
    head.push({ x: leg.x, y: join.y + (0.25 * Math.max(left, 0)) / 12, z: leg.z, level: "joist", hole: false });
    prev = leg;
  }
  return [...head, ...joist];
}

interface TieHost {
  name: string;
  at: Vec3;
  /** The host segment is vertical, so a horizontal branch is a sanitary tee and the roll rule does not apply. */
  vertical: boolean;
  /** Plan direction of a horizontal host. The branch comes in on the other axis. */
  along: "x" | "z";
  size: Nominal;
}

/**
 * The underfloor roll cannot reach a host that sits past the stack: the wall run would hit the stack,
 * and the only stack-clear drop in that bay is already the washer. A sanitary tee on the washer's
 * wall arm stays in the cavity, falls toward the closet, and bores nothing.
 */
function wallArmTie(
  project: Project,
  fixture: LaneFixture,
  placed: Placed[],
): { placed: Placed; edges: LaneEdge[]; nodePoint: Map<string, number> } | null {
  if (fixture.outlet !== "wall" || fixture.kind !== "lavatory") return null;
  const cavity = cavityCenterZ(project, fixture.drainSize);
  const floor = project.floor.topIn;
  const sweep = sizeRow("long-sweep", String(fixture.drainSize), project.material)?.centerToEnd ?? 3.25;
  let best: { name: string; at: Vec3; gap: number } | null = null;
  for (const run of placed) {
    if (run.service !== "drain" || run.size < fixture.drainSize) continue;
    for (let i = 1; i < run.points.length - 1; i++) {
      const prev = run.points[i - 1];
      const at = run.points[i];
      const next = run.points[i + 1];
      // The elbow where the wall arm turns down. A tee here is the double fitting, not a second pipe beside it.
      const arm = Math.hypot(at.x - prev.x, at.z - prev.z);
      const drop = Math.hypot(next.x - at.x, next.z - at.z);
      if (arm < 6 || Math.abs(at.y - prev.y) > arm * 0.2) continue;
      if (drop > 1.2 || prev.y - next.y < 4) continue;
      if (Math.min(prev.y, at.y) < floor + 8) continue;
      if (Math.abs(at.z - cavity) > 1.2) continue;
      if (at.y > fixture.at.y - 6) continue;
      const gap = Math.abs(at.x - fixture.at.x);
      if (gap + 0.05 < sweep || gap > 20) continue;
      if (!best || gap < best.gap) best = { name: run.name, at, gap };
    }
  }
  if (!best) return null;
  const head = lavHead(project, fixture, cavity);
  if (!head) return null;
  const points = head.map((point) => v(point.x, point.y, point.z));
  const tee = points[points.length - 1];
  if (Math.abs(best.at.x - tee.x) > 0.4) {
    const run = Math.abs(best.at.x - tee.x);
    const y = tee.y - (0.25 * run) / 12;
    if (y < best.at.y + 4) return null;
    points.push(v(best.at.x, y, cavity));
  }
  points.push(v(best.at.x, best.at.y, best.at.z));
  const size = fixture.drainSize;
  if (crossesStackRun(project, size, points)) return null;
  if (freshJoistBores(project, points, size).length) return null;
  if (!polylineClears(points, PIPE_OD[size] / 2, pipeBodies(placed), project.pipeClearanceIn)) return null;
  if (!wallTieSlope(points, size)) return null;
  const id = `${fixture.fixtureId}-drain`;
  drainHost.set(id, best.name);
  return {
    placed: {
      id,
      name: `${fixture.name} drain`,
      size,
      service: "drain",
      nodes: [],
      points: clean(points),
      entryLimit: `Tied into ${best.name} with a sanitary tee in the wall. The underfloor roll cannot pass the stack without a new joist bore.`,
    },
    edges: [],
    nodePoint: new Map(),
  };
}

/**
 * When the underfloor search would bore a joist or share the closet's lane, stay in the wall,
 * drop through the plate in the host's bay, and roll into a drain that is already there.
 * Thomas's own search path is kept: this runs only when that path is missing or colliding.
 */
function wallBayTie(
  project: Project,
  fixture: LaneFixture,
  placed: Placed[],
  blockX: number[],
): { placed: Placed; edges: LaneEdge[]; conflict?: boolean; nodePoint: Map<string, number> } | null {
  if (fixture.outlet !== "wall" || project.routeOptions?.shareDrains === false) return null;
  const size = fixture.drainSize;
  const band = joistClearBand(project, size);
  if (!band) return null;
  const cavity = cavityCenterZ(project, size);
  const hosts = tieHosts(project, placed, fixture);
  const bodies = pipeBodies([
    ...placed,
    ...project.runs.filter((run) => run.id === "air-stack" || run.id === "main-drain"),
  ]);
  const radius = PIPE_OD[size] / 2;
  const notes: string[] = [];
  if (!hosts.length) notes.push("no drain is placed to tie into");
  // A rolled entry wins. A quarter-slope entry is only used when no roll fits.
  for (const requireRoll of [true, false]) {
  for (const host of hosts) {
    const shifts = host.vertical ? [0, 1.5, -1.5, 3, -3] : [0];
    for (const shift of shifts) {
    for (const roll of [45, 22.5] as const) {
      const at = v(host.at.x, host.at.y + shift, host.at.z);
      const built = layWallTie(project, fixture, { ...host, at }, cavity, band, blockX, roll, requireRoll);
      if (!("fail" in built)) {
        dropReversals(built.points);
        squareStubs(built.points);
        steepenFlat(project, built.points, size >= 3 ? 0.125 : 0.25, 2, size);
      }
      if ("fail" in built) {
        if (notes.length < 8) notes.push(explainTieFail(host.name, roll, built.fail));
        continue;
      }
      const bores = freshJoistBores(project, built.points, size);
      if (bores.length) {
        if (notes.length < 8) notes.push(joistRefusal(fixture.name, bores));
        continue;
      }
      if (!polylineClears(built.points, radius, bodies, project.pipeClearanceIn)) {
        if (notes.length < 8) notes.push(`${roll}° into ${host.name} shares a pipe`);
        continue;
      }
      if (!wallTieSlope(built.points, size)) {
        if (notes.length < 8) notes.push(`${roll}° into ${host.name} is flatter than a quarter`);
        continue;
      }
      const id = `${fixture.fixtureId}-drain`;
      drainHost.set(id, host.name);
      return {
        placed: {
          id,
          name: `${fixture.name} drain`,
          size,
          service: "drain",
          nodes: [],
          points: built.points,
          entryLimit: built.why,
        },
        edges: [],
        nodePoint: new Map(),
      };
    }
    }
  }
  }
  if (notes.length) {
    routeRefusal.set(fixture.fixtureId, `${fixture.name} has no valid route. ${notes.join("; ")}`);
  } else if (!routeRefusal.has(fixture.fixtureId)) {
    routeRefusal.set(
      fixture.fixtureId,
      `${fixture.name} has no valid route. The wall run cannot reach an existing drain without a new joist bore.`,
    );
  }
  return null;
}

function tieHosts(project: Project, placed: Placed[], fixture: LaneFixture): TieHost[] {
  const hosts: TieHost[] = [];
  const runs = [
    ...placed.filter((run) => run.service === "drain" && run.size >= fixture.drainSize),
    ...project.runs.filter((run) => run.id === "main-drain").map((run) => ({ ...run, nodes: [] as string[] }) as Placed),
  ];
  for (const run of runs) {
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      const plan = Math.hypot(b.x - a.x, b.z - a.z);
      const rise = Math.abs(b.y - a.y);
      if (rise > 4 && plan < 0.6) {
        const low = a.y < b.y ? a : b;
        const high = a.y < b.y ? b : a;
        // A standpipe is in the wall. The tie has to land on a drain that reaches the main.
        if (low.y > project.floor.topIn) continue;
        const cavityZ = cavityCenterZ(project, fixture.drainSize);
        if (Math.abs(low.z - cavityZ) < 1.2) continue;
        if (Math.abs(low.z - cavityZ) > 18) continue;
        const taken = placed.some(
          (other) =>
            other.id !== run.id &&
            other.points.some((point) => Math.hypot(point.x - low.x, point.z - low.z) < 4 && point.y < project.floor.topIn),
        );
        if (taken) continue;
        const y = Math.min(high.y - 1, Math.max(low.y + 0.8, project.floor.topIn - 2));
        if (y > low.y + 0.4 && y < high.y - 0.4) hosts.push({ name: run.name, at: v(low.x, y, low.z), vertical: true, along: "z", size: run.size });
        hosts.push({ name: run.name, at: v(low.x, low.y + 0.6, low.z), vertical: true, along: "z", size: run.size });
      } else if (plan > 8 && rise < plan && Math.max(a.y, b.y) < project.floor.topIn - 0.5) {
        const mainX = project.runs.find((item) => item.id === "main-drain")?.points[0]?.x;
        // A wall tie's own approach is not a host. The next fixture ties to the closet, the shower, or the main.
        if (mainX !== undefined && Math.min(a.z, b.z) < 12 && Math.abs((a.x + b.x) / 2 - mainX) > 3) continue;
        const along = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z) ? "x" : "z";
        for (const t of [0.35, 0.65, 1]) {
          hosts.push({
            name: run.name,
            at: v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t),
            vertical: false,
            along,
            size: run.size,
          });
        }
      }
    }
  }
  hosts.sort((a, b) => Number(b.vertical) - Number(a.vertical) || Math.hypot(a.at.x - fixture.at.x, a.at.z - fixture.at.z) - Math.hypot(b.at.x - fixture.at.x, b.at.z - fixture.at.z));
  return hosts.slice(0, 24);
}

/**
 * A run along the joists, off the main, is a second main once it passes 18".
 * Break it with a jog that stays in the same joist bay, so each piece is a short tie
 * and each leg can hold a long-sweep.
 */
function appendShortTies(points: Vec3[], project: Project, x: number, y0: number, y1: number, z0: number, z1: number, size: Nominal): void {
  const dz = z1 - z0;
  const adz = Math.abs(dz);
  if (adz <= 16.5) {
    points.push(v(x, y1, z1));
    return;
  }
  const centers = joistCenters(project.floor);
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  let lo = -1e9;
  let hi = 1e9;
  for (const center of centers) {
    if (center <= x && center > lo) lo = center;
    if (center >= x && center < hi) hi = center;
  }
  const jog = hi - (half + radius + 0.25) - x >= 3.6 ? 3.6 : x - (lo + half + radius + 0.25) >= 3.6 ? -3.6 : 0;
  if (jog === 0) {
    points.push(v(x, y1, z1));
    return;
  }
  const sign = Math.sign(dz) || 1;
  let z = z0;
  let lane = x;
  const yAt = (at: number) => y0 + (y1 - y0) * (Math.abs(at - z0) / adz);
  while (Math.abs(z1 - z) > 16.5) {
    const nz = z + sign * 12;
    const rest = Math.abs(z1 - nz);
    points.push(v(lane, yAt(nz), nz));
    // Jogging out and straight back at this station is a 180°. Stay on the lane when the rest is a short tie.
    if (rest <= 16.5) {
      z = nz;
      break;
    }
    const next = lane === x ? x + jog : x;
    points.push(v(next, yAt(nz) - (0.25 * 3.6) / 12, nz));
    lane = next;
    z = nz;
  }
  if (lane !== x) {
    points.push(v(lane, yAt(z) - 0.02, z));
    points.push(v(x, yAt(z) - (0.25 * 3.6) / 12, z));
  }
  points.push(v(x, y1, z1));
}

function explainTieFail(host: string, roll: number, fail: string): string {
  if (fail === "no drop") return `The bay beside ${host} has no drop that clears the studs and the stack.`;
  if (fail === "no trap") return `The washer trap does not fit in the wall between the studs and the stack.`;
  if (fail.startsWith("roll y")) return `A ${roll}° roll into ${host} would leave the joist.`;
  if (fail === "roll room" || fail === "short roll" || fail === "drop y" || fail === "band") return `A ${roll}° roll into ${host} does not fit in the joist.`;
  if (fail === "shares a pipe" || fail === "stack") return `The tie into ${host} would share a pipe that is already there.`;
  if (fail.startsWith("rise")) return `The branch into ${host} would enter below 22.5°.`;
  if (fail === "climbs") return `The tie into ${host} would have to climb.`;
  if (fail === "short offset" || fail === "tie length" || fail === "short approach") return `The tie into ${host} is too short for the fitting.`;
  if (fail === "wall too low" || fail === "no drop height" || fail === "arm overshoots") return `The wall run cannot reach a drop into ${host}.`;
  return `The tie into ${host} does not fit (${fail}).`;
}

/** Drop in the host's bay and meet a vertical drain from the side, at a quarter slope. A vertical host takes a sanitary tee, so the branch does not have to roll up. */
function layVerticalTie(
  project: Project,
  fixture: LaneFixture,
  host: TieHost,
  cavity: number,
  band: { low: number; high: number },
  dropX: number,
  requireRoll = false,
): { points: Vec3[]; why?: string } | { fail: string } {
  const fail = (why: string): { fail: string } => ({ fail: why });
  const size = fixture.drainSize;
  const sweep = sizeRow("long-sweep", String(size), project.material)?.centerToEnd ?? 3.25;
  const adx = Math.abs(host.at.x - dropX);
  const adz = Math.abs(host.at.z - cavity);
  if (adx > 0.4 && adx < sweep - 0.05) return fail("short offset");
  if (adz < sweep - 0.05 || adz > 17) return fail("tie length");
  const zFall = (0.25 * adz) / 12;
  const tan = Math.tan((22.5 * Math.PI) / 180);
  // Land on the vertical, then roll the last leg at 22.5° when the joist has the room.
  let endY = Math.min(host.at.y, band.high - 0.5 - zFall);
  let room = Math.max(0, band.high - 0.15 - endY);
  let rollPlan = adx > 0.4 ? Math.min(adx, room / tan) : 0;
  let useRoll = rollPlan >= 0.8;
  let yRoll = endY + (useRoll ? rollPlan * tan : 0);
  let flat = Math.max(0, adx - (useRoll ? rollPlan : 0));
  let flatFall = (0.25 * flat) / 12;
  let dropY = yRoll + flatFall + zFall;
  if (requireRoll && !useRoll) return fail("roll room");
  if (dropY > band.high - 0.1 || endY < band.low + 0.3) {
    if (requireRoll) return fail("band");
    const xFall = (0.25 * adx) / 12;
    endY = Math.min(host.at.y, band.high - 0.4 - zFall - xFall);
    useRoll = false;
    rollPlan = 0;
    yRoll = endY;
    flat = adx;
    flatFall = xFall;
    dropY = endY + xFall + zFall;
  }
  if (endY < band.low + 0.3 || dropY > band.high - 0.1) return fail("band");
  const head = fixture.kind === "clothes-washer" ? washerHead(project, fixture, dropX, cavity) : lavHead(project, fixture, cavity);
  if (!head) return fail("no trap");
  const tee = head[head.length - 1];
  const points = head.map((point) => v(point.x, point.y, point.z));
  if (Math.abs(dropX - tee.x) > 0.4) {
    const run = Math.abs(dropX - tee.x);
    const y = tee.y - (0.25 * run) / 12;
    if (y < project.floor.topIn + 6) return fail("wall too low");
    points.push(v(dropX, y, cavity));
  }
  const top = points[points.length - 1];
  if (top.y < dropY + 4) return fail("no drop height");
  points.push(v(dropX, dropY, cavity));
  if (adz > 0.4) points.push(v(dropX, yRoll + flatFall, host.at.z));
  if (flat > 0.4) {
    const sign = Math.sign(host.at.x - dropX) || 1;
    points.push(v(host.at.x - sign * (useRoll ? rollPlan : 0), yRoll, host.at.z));
  }
  if (adx > 0.4 || adz <= 0.4) points.push(v(host.at.x, endY, host.at.z));
  const prev = points[points.length - 2];
  const end = points[points.length - 1];
  if (!prev || end.y > prev.y + 0.05) return fail("climbs");
  if (crossesStackRun(project, size, points)) return fail("stack");
  return { points: clean(points) };
}

function layWallTie(
  project: Project,
  fixture: LaneFixture,
  host: TieHost,
  cavity: number,
  band: { low: number; high: number },
  blockX: number[],
  roll: 45 | 22.5,
  requireRoll = false,
): { points: Vec3[]; why?: string } | { fail: string } {
  const fail = (why: string): { fail: string } => ({ fail: why });
  const size = fixture.drainSize;
  const dropX = chooseDropX(project, fixture, host, cavity, blockX, roll);
  if (dropX === undefined) return fail("no drop");
  if (host.vertical) return layVerticalTie(project, fixture, host, cavity, band, dropX, requireRoll);
  const dx = host.at.x - dropX;
  const dz = host.at.z - cavity;
  const adx = Math.abs(dx);
  const adz = Math.abs(dz);
  const tan = Math.tan((roll * Math.PI) / 180);
  const sweep = sizeRow("long-sweep", String(size), project.material)?.centerToEnd ?? 3.25;
  // An offset entry turns from the z run into the branch. Both legs have to hold a long-sweep.
  if (adx > 0.4 && adx < sweep - 0.05) return fail("short offset");
  const endY = host.at.y;
  // Same x as the host: the roll is along z, and it stops short so the approach stays a separate leg.
  const room = (band.high - endY - 0.25) / tan;
  // The inline roll continues the z run, so it is the branch, not a long-sweep elbow. A short leg fits a tight bay.
  if (!host.vertical && adx <= 0.4 && room < 1.2) return fail("roll room");
  const rollPlan = adx > 0.4 ? adx : host.vertical ? 0 : Math.min(Math.max(adz - 4, 0), room);
  if (!host.vertical && rollPlan < 1.2) return fail("short roll");
  const approach = Math.max(0, adz - (adx > 0.4 ? 0 : rollPlan));
  if (approach < sweep - 0.05 && adz > 0.4) return fail("short approach");
  const rollStartY = endY + rollPlan * tan;
  if (rollPlan > 0.4 && (rollStartY < band.low + 0.05 || rollStartY > band.high - 0.05)) return fail(`roll y ${rollStartY.toFixed(1)} outside ${band.low.toFixed(1)}..${band.high.toFixed(1)}`);
  const zFall = (0.25 * approach) / 12;
  const dropY = (rollPlan > 0.4 ? rollStartY : endY) + zFall;
  if (dropY > band.high - 0.05 || dropY < band.low + 0.05) return fail("drop y");
  const head = fixture.kind === "clothes-washer" ? washerHead(project, fixture, dropX, cavity) : lavHead(project, fixture, cavity);
  if (!head) return fail("no trap");
  const tee = head[head.length - 1];
  const towardHost = Math.sign(host.at.x - fixture.at.x) || 1;
  if ((tee.x - fixture.at.x) * towardHost > Math.abs(dropX - fixture.at.x) + 1.5) return fail("arm overshoots");
  const points = head.map((point) => v(point.x, point.y, point.z));
  if (Math.abs(dropX - tee.x) > 0.4) {
    const run = Math.abs(dropX - tee.x);
    const y = tee.y - (0.25 * run) / 12;
    if (y < project.floor.topIn + 6) return fail("wall too low");
    points.push(v(dropX, y, cavity));
  }
  const top = points[points.length - 1];
  if (top.y < dropY + 4) return fail("no drop height");
  points.push(v(dropX, dropY, cavity));
  const zSign = Math.sign(dz) || 1;
  if (approach > 0.4) {
    const zEnd = host.at.z - zSign * (adx > 0.4 ? 0 : rollPlan);
    const yEnd = rollPlan > 0.4 && adx <= 0.4 ? rollStartY : dropY - zFall;
    appendShortTies(points, project, dropX, dropY, yEnd, cavity, zEnd, size);
  }
  if (rollPlan > 0.4) points.push(v(host.at.x, endY, host.at.z));
  else {
    const last = points[points.length - 1];
    last.x = host.at.x;
    last.y = endY;
    last.z = host.at.z;
  }
  const prev = points[points.length - 2];
  const end = points[points.length - 1];
  if (!prev || end.y > prev.y + 0.05) return fail("climbs");
  if (!host.vertical && rollPlan > 0.4) {
    const plan = Math.hypot(end.x - prev.x, end.z - prev.z);
    const rise = plan > 0.2 ? (Math.atan2(prev.y - end.y, plan) * 180) / Math.PI : 90;
    if (rise < 22.5 - 1 || rise > roll + 4) return fail(`rise ${rise.toFixed(0)}`);
  }
  if (crossesStackRun(project, size, points)) return fail("stack");
  return {
    points: clean(points),
    why: roll < 45 && rollPlan > 0.4 ? "A 45° roll does not fit in this bay, so the branch is rolled 22.5°." : undefined,
  };
}

function chooseDropX(project: Project, fixture: LaneFixture, host: TieHost, cavity: number, blockX: number[], roll: number): number | undefined {
  const size = fixture.drainSize;
  const radius = PIPE_OD[size] / 2;
  const hostR = PIPE_OD[host.size] / 2;
  const zone = pipeKeep(project, size);
  const centers = joistCenters(project.floor);
  const half = joistThickness(project.floor) / 2;
  let lo = -1e9;
  let hi = 1e9;
  for (const center of centers) {
    if (center <= host.at.x && center > lo) lo = center;
    if (center >= host.at.x && center < hi) hi = center;
  }
  const studs = studCenters(project.wall);
  // The drop sits in the bay, beside the stud, not through it. The face plus the pipe radius is the wood.
  const studClear = 0.75 + radius + 0.15;
  // A host that runs along x is met from the wall side, at its own x. A host that runs along z
  // cannot take a second pipe on that x, so the drop sits off to the side.
  const minDx = host.vertical || host.along === "x" ? 0 : Math.max(hostR + radius + project.pipeClearanceIn, 3.2);
  const sweep = sizeRow("long-sweep", String(size), project.material)?.centerToEnd ?? 3.25;
  const need = roll >= 40 ? sweep : Math.max(3.2, (sizeRow("sixteenth-bend", String(size), project.material)?.centerToEnd ?? 0.8) + 0.4);
  const toward = Math.sign(fixture.at.x - host.at.x) || -1;
  const span = fixture.kind === "clothes-washer" ? (catalogTrap(size, project.material)?.inletToOutletFace ?? 6.6) : 0;
  const arm = fixture.kind === "clothes-washer" ? 8 : 0;
  // A drop may sit in the open bay, or centered on a stud. A centered 2" bore fits a 3.5" stud (amber past 60%).
  const studOk = (at: number) =>
    studs.every((center) => {
      const gap = Math.abs(center - at);
      return gap <= 0.4 || gap >= studClear;
    });
  const clearOf = (at: number) => studOk(at) && Math.hypot(at - zone.x, cavity - zone.z) >= zone.keep - 0.05;
  const ok = (x: number, offset: number) => {
    if (x <= lo + half + radius + 0.12 || x >= hi - half - radius - 0.12) return false;
    if (Math.hypot(x - zone.x, cavity - zone.z) < zone.keep + 0.45) return false;
    if (!studOk(x)) return false;
    if (blockX.some((at) => Math.abs(at - x) < 4)) return false;
    if (offset + 0.05 < minDx) return false;
    if (offset > 0.4 && offset + 0.05 < need) return false;
    if (arm > 0) {
      const sign = Math.sign(x - fixture.at.x) || 1;
      let trapOk = false;
      for (let extra = 0; extra <= 8 && !trapOk; extra += 0.5) {
        const stand = x - sign * (span + arm + extra);
        const outlet = stand + sign * span;
        if (clearOf(stand) && clearOf(outlet)) trapOk = true;
      }
      if (!trapOk) return false;
    }
    return true;
  };
  if (!host.vertical && host.along === "x") {
    if (ok(host.at.x, 0)) return host.at.x;
    for (let step = 3.4; step <= 6; step += 0.4) {
      for (const sign of [toward, -toward]) {
        const x = host.at.x + sign * step;
        if (ok(x, step)) return x;
      }
    }
    return undefined;
  }
  if (ok(host.at.x, 0)) return host.at.x;
  for (const sign of [toward, -toward]) {
    for (let step = 0.25; step <= 14; step += 0.25) {
      const x = host.at.x + sign * step;
      if (ok(x, step)) return x;
    }
  }
  return undefined;
}

function washerHead(project: Project, fixture: LaneFixture, dropX: number, cavity: number): Vec3[] | null {
  const size = fixture.drainSize;
  const trap = catalogTrap(size, project.material);
  const span = trap?.inletToOutletFace ?? 6.6;
  const down = trap?.inletToBottom ?? 4.75;
  const back = trap?.outletToBottom ?? 2.25;
  const flood = fixture.floodRimIn;
  const weirY = flood - 24;
  const bottomY = weirY - down;
  const outletY = weirY - (down - back);
  const face = project.wall.faceIn + wallThickness(project.wall);
  const radius = PIPE_OD[size] / 2;
  let roomZ = face + radius + 0.25;
  if (Math.abs(roomZ - cavity) < 4.5) roomZ = cavity + Math.sign(roomZ - cavity || 1) * 4.5;
  // The arm ends at the drop. The standpipe sits upstream, toward the fixture, so the trap does not turn back.
  const sign = Math.sign(dropX - fixture.at.x) || 1;
  const studs = studCenters(project.wall);
  const clear = 0.75 + radius + 0.15;
  const clearOf = (at: number) =>
    studs.every((center) => {
      const gap = Math.abs(center - at);
      return gap <= 0.4 || gap >= clear;
    });
  const zone = pipeKeep(project, size);
  const inStack = (x: number) => Math.hypot(x - zone.x, cavity - zone.z) < zone.keep - 0.05;
  let standX = 0;
  let outletX = 0;
  let arm = 0;
  let placed = false;
  for (let extra = 0; extra <= 8 && !placed; extra += 0.5) {
    arm = 8 + extra;
    standX = dropX - sign * (span + arm);
    outletX = standX + sign * span;
    if (clearOf(standX) && clearOf(outletX) && clearOf(dropX) && !inStack(standX) && !inStack(outletX) && !inStack(dropX)) placed = true;
  }
  if (!placed) return null;
  const armY = outletY - (0.25 * arm) / 12;
  const head: Vec3[] = [v(fixture.at.x, flood, roomZ), v(fixture.at.x, flood, cavity)];
  if (Math.abs(standX - fixture.at.x) > 0.4) head.push(v(standX, flood - (0.25 * Math.abs(standX - fixture.at.x)) / 12, cavity));
  head.push(
    v(standX, weirY, cavity),
    v(standX, bottomY, cavity),
    v(outletX, bottomY, cavity),
    v(outletX, outletY, cavity),
    v(dropX, armY, cavity),
  );
  return head;
}

function lavHead(project: Project, fixture: LaneFixture, cavity: number): Vec3[] | null {
  const size = fixture.drainSize;
  const face = project.wall.faceIn + wallThickness(project.wall);
  const radius = PIPE_OD[size] / 2;
  let roomZ = face + radius + 0.25;
  if (Math.abs(roomZ - cavity) < 4.5) roomZ = cavity + Math.sign(roomZ - cavity || 1) * 4.5;
  return [v(fixture.at.x, fixture.at.y, roomZ), v(fixture.at.x, fixture.at.y, cavity)];
}

function crossesStackRun(project: Project, size: Nominal, points: Vec3[]): boolean {
  const zone = pipeKeep(project, size);
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const steps = Math.max(2, Math.ceil(dist(a, b) / 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (Math.hypot(x - zone.x, z - zone.z) < zone.keep + 0.35) return true;
    }
  }
  return false;
}

function wallTieSlope(points: Vec3[], size: Nominal): boolean {
  const floor = size >= 3 ? 0.125 : 0.24;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (Math.max(a.y, b.y) > 2 && Math.min(a.y, b.y) > 1) {
      const plan = Math.hypot(b.x - a.x, b.z - a.z);
      if (plan < 12) continue;
      if (((a.y - b.y) * 12) / plan < floor - 1e-3) return false;
    }
  }
  return true;
}

/**
 * After the trap arm, stay in the wall for about two stud bays toward the main, drop through
 * the bottom plate, and enter the existing drain from above at 45°. The buried path is kept
 * only when a new joist bore is allowed. Otherwise the caller reports that there is no valid route.
 */
function wallWye(
  project: Project,
  standX: number,
  sign: number,
  tee: Draft,
  drafts: Draft[],
  cavity: number,
  size: Nominal,
  others: Vec3[][] = [],
  blockX: number[] = [],
  rollDeg = 45,
): Draft[] | null {
  // Pulling the lavatory onto its own drain uses the closet corner this wye would occupy.
  if (project.routeOptions?.shareDrains === false) return null;
  const host = drafts[drafts.length - 1];
  if (!host || host.y >= tee.y - 1) return null;
  const spacing = project.wall.spacingIn || 16;
  const zone = pipeKeep(project, size);
  const toward = Math.sign(host.x - standX) || sign || 1;
  const radius = PIPE_OD[size] / 2;
  const studs = studCenters(project.wall);
  const joists = joistCenters(project.floor);
  const joistHalf = joistThickness(project.floor) / 2;
  // 1" to the stud face, and the centerline stays outside the joist body. The two keeps
  // overlap by a fraction of an inch at a stud that sits on a joist, so the step is fine.
  const studKeep = 0.75 + radius + 1.02;
  const joistKeep = joistHalf + radius - 0.02;
  const inWood = (at: number) =>
    studs.some((center) => Math.abs(center - at) < studKeep) ||
    joists.some((center) => Math.abs(center - at) < joistKeep);
  const crosses = (x0: number, x1: number) =>
    joists.some((center) => center > Math.min(x0, x1) + joistHalf + radius && center < Math.max(x0, x1) - joistHalf - radius);
  let aim = standX + toward * spacing * 2;
  if ((host.x - aim) * toward < 0) aim = host.x;
  const zGap = Math.abs(cavity - zone.z);
  // The vent takeoff is a sanitary tee, so the hub, not the barrel, has to clear the stack.
  const takeoffKeep = zone.keep + 0.45;
  const needX = zGap >= takeoffKeep ? 0 : Math.sqrt(Math.max(0, takeoffKeep * takeoffKeep - zGap * zGap));
  const stackLimit = zone.x - toward * (needX + 0.15);
  if ((stackLimit - standX) * toward > 1 && (aim - stackLimit) * toward > 0) aim = stackLimit;
  let runX = aim;
  if (inWood(runX) || Math.hypot(runX - zone.x, cavity - zone.z) < zone.keep) {
    let found = false;
    for (let step = 0.05; step <= spacing * 2; step += 0.05) {
      const back = aim - toward * step;
      if ((back - tee.x) * toward < 2) break;
      if (!inWood(back) && Math.hypot(back - zone.x, cavity - zone.z) >= zone.keep) {
        runX = back;
        found = true;
        break;
      }
    }
    if (!found) return null;
  }
  if ((runX - tee.x) * toward < 2) return null;
  // Another wall fixture drops through this same cavity. Its vertical crosses the horizontal run.
  const spanLo = Math.min(standX, runX) - 2;
  const spanHi = Math.max(standX, runX) + 2;
  if (blockX.some((at) => at > spanLo && at < spanHi)) return null;
  const tail: Draft[] = [];
  const wallPlan = Math.abs(runX - tee.x);
  let y = tee.y - (0.25 * wallPlan) / 12;
  tail.push({ x: runX, y, z: cavity, level: "wall", hole: false });
  // The plate sees the barrel when the elbow is a long-sweep below it.
  const plateBottom = project.floor.topIn + (project.subfloorIn ?? 0);
  const hostSize = hostNominal(project, host);
  const joint = PIPE_OD[hostSize] / 2 + 0.45;
  const plateSafe = plateBottom - 3.5;
  const wantFall = Math.max(1.05, (joint - 0.55) / Math.SQRT2);
  y = Math.min(host.y + wantFall, plateSafe);
  if (y - host.y < 1) return null;
  let x = runX;
  let z = cavity;
  tail.push({ x, y, z, level: "wall", hole: false });
  const fall = y - host.y;
  if (fall < 1) return null;
  // The 45 into the host has to leave a run that is already parallel to the host, or the
  // corner is a long-sweep and the wye leg is too short for one. Walking that parallel run
  // the whole way from the cross puts a second pipe on the closet: the elbow leg and the
  // wye both meet it, and the bay closes into a triangle. The parallel piece is one eighth
  // bend. Everything else stays at the drop.
  const eighth = sizeRow("eighth-bend", String(size), project.material)?.centerToEnd ?? 1.5;
  const sweep = sizeRow("long-sweep", String(size), project.material)?.centerToEnd ?? 3.25;
  const leg = eighth + 0.15;
  const dirZ = Math.sign(host.z - z) || 1;
  const dirX = Math.sign(host.x - x) || 1;
  // Charlotte 600/601 takes the branch off at 45°. The router rolls that up first.
  // 22.5° is the fallback when the bay cannot hold the 45° leg.
  const branchDeg = rollDeg === 22.5 ? 22.5 : (family("wye").branchDeg ?? 45);
  const along = fall / Math.tan((branchDeg * Math.PI) / 180);
  const wyeZ = host.z - dirZ * along;
  // The eighth bend that lines up with the wye sits on the closet's x. It has to start
  // outside the closet barrel, or the 45 that turns into it overlaps that pipe.
  const keepOut = hubOutsideDiameter(hostSize) / 2 + radius + Math.max(project.pipeClearanceIn, 0.25) + 0.5;
  const stub = Math.max(leg, keepOut - fall);
  const stubZ = wyeZ - dirZ * stub;
  const crossX = host.x - dirX * leg;
  const crossZ = stubZ - dirZ * leg;
  if ((crossZ - z) * dirZ < sweep + 0.05) return null;
  if ((crossX - x) * dirX < sweep + 0.05) return null;
  z = crossZ;
  tail.push({ x, y, z, level: "joist", hole: false });
  const nearest = Math.min(Math.max(x, crossX), Math.max(Math.min(x, crossX), zone.x));
  if (crosses(x, crossX) || Math.hypot(nearest - zone.x, z - zone.z) < zone.keep) return null;
  x = crossX;
  tail.push({ x, y, z, level: "joist", hole: false });
  x = host.x;
  z = stubZ;
  tail.push({ x, y, z, level: "joist", hole: false });
  z = wyeZ;
  tail.push({ x, y, z, level: "joist", hole: false });
  const left = Math.abs(host.z - z);
  const rise = (Math.atan2(fall, Math.max(left, 0.01)) * 180) / Math.PI;
    if (left < 1 || fall < 1 || Math.abs(rise - branchDeg) > 4 || Math.abs(host.x - x) > 0.4) return null;
  tail.push({ x: host.x, y: host.y, z: host.z, level: "joist", hole: false });
  // The last segment is the wye. A pipe ahead of that joint has to clear drains already placed.
  const limit = radius + PIPE_OD[3] / 2 + Math.max(project.pipeClearanceIn, 0.25);
  for (let i = 1; i < tail.length - 1; i++) {
    for (const run of others) {
      for (let j = 1; j < run.length; j++) {
        const prox = segmentProximity(tail[i - 1], tail[i], run[j - 1], run[j]);
        if (prox.gap >= limit) continue;
        if (dist(prox.point, host) < joint + 1) continue;
        return null;
      }
    }
  }
  return tail;
}

function hostNominal(project: Project, host: Draft): Nominal {
  const run = project.runs.find(
    (item) =>
      item.service === "drain" &&
      item.points.length > 1 &&
      item.points.some((point, index) => index > 0 && segmentProximity(item.points[index - 1], point, host, host).gap <= 0.6),
  );
  return (run?.size as Nominal) ?? 3;
}

/** Barrel radius plus the required gap. A fitting leg is not added: Thomas's tie already sits inside that. */
function pipeKeep(project: Project, size: Nominal): { x: number; z: number; keep: number; stackR: number } {
  const stack = project.runs.find((run) => run.id === "air-stack");
  const stackSize = (stack?.size as Nominal) ?? 2;
  const stackR = PIPE_OD[stackSize] / 2;
  return {
    x: stack?.points[0]?.x ?? project.stack.alongIn,
    z: stack?.points[0]?.z ?? 0,
    stackR,
    keep: stackR + PIPE_OD[size] / 2 + Math.max(project.pipeClearanceIn, 0.25),
  };
}

function planGap(a: Vec3, b: Vec3, x: number, z: number): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  const t = len2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
  return Math.hypot(a.x + abx * t - x, a.z + abz * t - z);
}

/**
 * A wall or joist run that passes through the stack is slid out to the near side and around.
 * The vent's last segment is allowed to land on the stack; a drain is not.
 */
function avoidStack(project: Project, points: Vec3[], size: Nominal, tie: boolean): void {
  if (points.length < 2) return;
  const zone = pipeKeep(project, size);
  const inside = (point: Vec3) => Math.hypot(point.x - zone.x, point.z - zone.z) < zone.keep - 0.05;
  const hits = (a: Vec3, b: Vec3) => planGap(a, b, zone.x, zone.z) < zone.keep - 0.05;
  const last = points.length - 1;
  let crowded = false;
  for (let i = 1; i < points.length; i++) {
    if (tie && i >= last - 1) continue;
    if (inside(points[i - 1]) || inside(points[i]) || hits(points[i - 1], points[i])) {
      crowded = true;
      break;
    }
  }
  if (!crowded || tie) return;
  const hit = points.findIndex((point, index) => index > 0 && (inside(point) || hits(points[index - 1], point)));
  if (hit < 1) return;
  const cavity =
    points
      .slice(0, hit)
      .map((point) => point.z)
      .find((z) => Math.abs(z - zone.z) > 0.5 && Math.abs(z - zone.z) < 4) ?? points[hit - 1].z;
  const side = Math.sign(points[hit - 1].x - zone.x) || Math.sign(points[0].x - zone.x) || 1;
  const zGap = Math.abs(cavity - zone.z);
  const needX = zGap >= zone.keep ? 0 : Math.sqrt(Math.max(0, zone.keep * zone.keep - zGap * zGap));
  const pastX = zone.x + side * (needX + 0.5);
  const head: Vec3[] = [];
  for (let i = 0; i < hit; i++) {
    const point = points[i];
    if (point.y > 1 && (point.x - pastX) * side < -0.2) break;
    head.push(v(point.x, point.y, point.z));
  }
  if (!head.length) head.push(v(points[0].x, points[0].y, points[0].z));
  const prev = head[head.length - 1];
  if (Math.abs(prev.x - pastX) > 0.4 && Math.abs(prev.z - cavity) < 1) {
    head.push(v(pastX, prev.y - (0.25 * Math.abs(pastX - prev.x)) / 12, prev.z));
  }
  let rejoin = points[points.length - 1];
  for (let i = hit; i < points.length; i++) {
    const point = points[i];
    if (point.y < project.floor.topIn && Math.hypot(point.x - zone.x, point.z - zone.z) >= zone.keep + 1) {
      rejoin = point;
      break;
    }
  }
  const dropped = head[head.length - 1];
  const outZ = Math.abs(rejoin.z - dropped.z) > 1 ? rejoin.z : dropped.z + Math.sign(dropped.z - zone.z || 1) * (zone.keep + 2);
  const plan = Math.abs(outZ - dropped.z) + Math.abs(rejoin.x - pastX);
  const dropY = Math.min(dropped.y - 4, rejoin.y + (0.26 * Math.max(plan, 1)) / 12);
  head.push(v(pastX, dropY, dropped.z));
  if (Math.abs(outZ - dropped.z) > 0.4) {
    const yOut = rejoin.y + (0.26 * Math.abs(rejoin.x - pastX)) / 12;
    head.push(v(pastX, yOut, outZ));
  }
  head.push(v(rejoin.x, rejoin.y, rejoin.z));
  const rest = points.slice(points.indexOf(rejoin) + 1).map((point) => v(point.x, point.y, point.z));
  points.length = 0;
  points.push(...clean([...head, ...rest]));
}

/** A dry vent that stops short, or runs across the stack, finishes on the near side and ties in. */
function finishVent(project: Project, points: Vec3[], size: Nominal): void {
  const stack = project.runs.find((run) => run.id === "air-stack");
  if (!stack || points.length < 2) return;
  const zone = pipeKeep(project, size);
  const end = points[points.length - 1];
  const onStack = Math.hypot(end.x - zone.x, end.z - zone.z) <= 0.4;
  let crosses = false;
  const stop = onStack ? points.length - 2 : points.length;
  for (let i = 1; i < stop; i++) {
    if (planGap(points[i - 1], points[i], zone.x, zone.z) < zone.keep - 0.05) {
      crosses = true;
      break;
    }
  }
  if (!(onStack && !crosses)) {
  const side = Math.sign(points[0].x - zone.x) || 1;
  const cavity = points.find((point) => Math.abs(point.z - zone.z) > 0.6 && Math.abs(point.z - zone.z) < 4)?.z ?? end.z;
  const zGap = Math.abs(cavity - zone.z);
  const needX = zGap >= zone.keep ? 0 : Math.sqrt(Math.max(0, zone.keep * zone.keep - zGap * zGap));
  const pastX = zone.x + side * (needX + 0.45);
  const kept: Vec3[] = [];
  for (const point of points) {
    if ((point.x - pastX) * side < -0.2) continue;
    if (Math.hypot(point.x - zone.x, point.z - zone.z) < zone.keep - 0.05) continue;
    kept.push(v(point.x, point.y, point.z));
  }
  if (!kept.length) kept.push(v(points[0].x, points[0].y, points[0].z));
  const riseY = Math.max(...points.map((point) => point.y), kept[kept.length - 1].y);
  const top = kept[kept.length - 1];
  if (top.y + 0.4 < riseY) kept.push(v(top.x, riseY, top.z));
  const at = kept[kept.length - 1];
  if (Math.abs(at.z - cavity) > 0.4) kept.push(v(at.x, riseY, cavity));
  if (Math.abs(at.x - pastX) > 0.4 || Math.abs(kept[kept.length - 1].z - cavity) > 0.4) kept.push(v(pastX, riseY, cavity));
  kept.push(v(zone.x, riseY, zone.z));
  points.length = 0;
  points.push(...clean(kept));
  }
  squareVentOntoStack(project, points);
}

/** The last leg meets the existing vent square-on: along the wall to its x, then straight into the pipe. */
function squareVentOntoStack(project: Project, points: Vec3[]): void {
  const stack = project.runs.find((run) => run.id === "air-stack");
  if (!stack || points.length < 2) return;
  const zone = pipeKeep(project, 2);
  const end = points[points.length - 1];
  if (Math.hypot(end.x - zone.x, end.z - zone.z) > 0.75) return;
  const y = end.y;
  const stackX = zone.x;
  const stackZ = zone.z;
  const cavity = points.find((point) => Math.abs(point.z - stackZ) > 0.5 && Math.abs(point.z - stackZ) < 4)?.z ?? end.z;
  while (points.length > 2) {
    const last = points[points.length - 1];
    const prev = points[points.length - 2];
    const closer = Math.hypot(last.x - stackX, last.z - stackZ) + 0.05 < Math.hypot(prev.x - stackX, prev.z - stackZ);
    const landed = Math.hypot(last.x - stackX, last.z - stackZ) <= 0.4;
    const level = Math.abs(last.y - y) < 0.5 && Math.abs(prev.y - y) < 0.5;
    if (level && (closer || landed)) {
      points.pop();
      continue;
    }
    break;
  }
  const tail = points[points.length - 1];
  if (Math.abs(tail.y - y) > 0.35) points.push(v(tail.x, y, tail.z));
  const risen = points[points.length - 1];
  if (Math.abs(risen.z - cavity) > 0.35) points.push(v(risen.x, y, cavity));
  const atCavity = points[points.length - 1];
  if (Math.abs(atCavity.x - stackX) > 0.35) points.push(v(stackX, y, atCavity.z));
  const atX = points[points.length - 1];
  if (Math.abs(atX.z - stackZ) > 0.2 || Math.abs(atX.x - stackX) > 0.2) points.push(v(stackX, y, stackZ));
  const shaped = clean(points);
  points.length = 0;
  points.push(...shaped);
}

/** A tie below or above the existing vent lengthens that pipe so the fitting sits on it. */
function extendExistingVent(project: Project, vents: { points: Vec3[] }[]): void {
  const stack = project.runs.find((run) => run.id === "air-stack");
  if (!stack || stack.points.length < 2) return;
  const x = stack.points[0].x;
  const z = stack.points[0].z;
  let low = Math.min(...stack.points.map((point) => point.y));
  let high = Math.max(...stack.points.map((point) => point.y));
  for (const vent of vents) {
    const end = vent.points[vent.points.length - 1];
    if (!end || Math.hypot(end.x - x, end.z - z) > 0.6) continue;
    low = Math.min(low, end.y);
    high = Math.max(high, end.y);
  }
  const bottom = stack.points.reduce((a, b) => (a.y <= b.y ? a : b));
  const top = stack.points.reduce((a, b) => (a.y >= b.y ? a : b));
  if (low < bottom.y - 0.05) bottom.y = low;
  if (high > top.y + 0.05) top.y = high;
  project.stack.bottomIn = Math.min(project.stack.bottomIn, low);
  project.stack.topIn = Math.max(project.stack.topIn, high);
}

/**
 * A short roll's fall is scored on the flat approach in front of it, and that approach's own plan
 * is the denominator. Raise the approach's upstream end by the missing quarter, and the same
 * amount back up the underfloor run, so the pipe ahead of the roll keeps its grade. The vertical
 * drop in the wall simply ends higher. A lift over 0.15" is left alone.
 */
function gradeRollApproach(project: Project, points: Vec3[], size: Nominal): void {
  const floor = project.floor.topIn;
  for (let i = points.length - 1; i >= 2; i--) {
    const start = points[i - 1];
    const end = points[i];
    const rollPlan = Math.hypot(end.x - start.x, end.z - start.z);
    const rollFall = start.y - end.y;
    if (rollPlan < 0.3 || rollPlan >= 4) continue;
    const rise = (Math.atan2(rollFall, rollPlan) * 180) / Math.PI;
    if (rise < 20 || rise > 50) continue;
    const up = points[i - 2];
    const approach = Math.hypot(start.x - up.x, start.z - up.z);
    if (approach < 12 || Math.max(up.y, start.y) > floor - 0.4) continue;
    if (segmentUsesExistingHole(project, up, start, size)) continue;
    const scored = up.y - start.y + rollFall;
    const grade = (scored * 12) / approach;
    if (grade >= 0.25 - 1e-4) continue;
    const lift = (0.252 * approach) / 12 - scored;
    if (lift <= 0.005 || lift > 0.15) continue;
    const saved = points.map((point) => point.y);
    up.y += lift;
    for (let k = i - 2; k >= 1; k--) {
      const prev = points[k - 1];
      const here = points[k];
      const back = Math.hypot(here.x - prev.x, here.z - prev.z);
      if (back < 0.6 && prev.y > here.y + 2) break;
      if (prev.y > floor - 0.4 || here.y > floor - 0.4) break;
      if (segmentUsesExistingHole(project, prev, here, size)) {
        for (let n = 0; n < points.length; n++) points[n].y = saved[n];
        return;
      }
      prev.y += lift;
    }
  }
}

/**
 * The approach runs parallel to a host that turns down a few inches away. Two hubs need a quarter inch
 * past the outsides, and 3.1" center to center is a hair short. Step the tail away, along the host.
 */
function easeOffHostDrop(project: Project, points: Vec3[], size: Nominal, host: Vec3[]): void {
  if (points.length < 4) return;
  const end = points[points.length - 1];
  const prev = points[points.length - 2];
  let vertX: number | undefined;
  for (let i = 1; i < host.length; i++) {
    const a = host[i - 1];
    const b = host[i];
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.6 || Math.abs(b.y - a.y) < 4) continue;
    if (Math.hypot(end.x - a.x, end.z - a.z) > 8) continue;
    if (Math.abs(prev.z - a.z) > 1.5) continue;
    const gap = Math.abs(prev.x - a.x);
    if (gap < 2.2 || gap > 3.35) continue;
    vertX = a.x;
  }
  if (vertX === undefined) return;
  const have = Math.abs(prev.x - vertX);
  const want = 3.4;
  const need = want - have;
  if (need <= 0.02 || need > 0.6) return;
  const sign = Math.sign(prev.x - vertX) || -1;
  const saved = points.map((point) => point.x);
  const tail = prev.x;
  for (let i = points.length - 1; i >= 1; i--) {
    if (Math.abs(points[i].x - tail) > 0.2) break;
    points[i].x += sign * need;
  }
  if (freshJoistBores(project, points, size).length) {
    for (let i = 0; i < points.length; i++) points[i].x = saved[i];
  }
}

/** A counted underfloor segment just under 1/4 in/ft is lifted at its upstream end. Hole grades stay. */
function steepenFlat(project: Project, points: Vec3[], target: number, protectTail = 0, size: Nominal = 2): void {
  const last = points.length - 2 - protectTail;
  for (let i = points.length - 2; i >= 0; i--) {
    const a = points[i];
    const b = points[i + 1];
    if (Math.max(a.y, b.y) > project.floor.topIn - 0.4) continue;
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    if (plan < 12) continue;
    const slope = ((a.y - b.y) * 12) / plan;
    if (slope >= target - 1e-4) continue;
    // A segment that actually passes through a drilled hole keeps that grade. Being near one does not.
    if (segmentUsesExistingHole(project, a, b, size)) continue;
    const need = b.y + (target * plan) / 12;
    const lift = need - a.y;
    if (i > last && lift > 0.4) continue;
    if (lift > 2) continue;
    const prior = i > 0 ? points[i - 1] : undefined;
    if (prior && prior.y + 0.02 < need) continue;
    if (a.y + 1e-4 < need) a.y = need;
  }
}

/** A half-inch kink that only drops a quarter inch is not a 22.5° fitting. The run ahead of it takes that fall. */
function absorbShallowKink(points: Vec3[]): void {
  for (let i = 2; i < points.length - 1; i++) {
    const prev = points[i - 2];
    const a = points[i - 1];
    const b = points[i];
    const next = points[i + 1];
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    if (plan > 1.2 || plan < 0.15) continue;
    if (Math.abs(b.z - a.z) > 0.35) continue;
    const drop = a.y - b.y;
    if (drop < 0.05 || drop > 0.45) continue;
    if (Math.hypot(a.x - prev.x, a.z - prev.z) < 8) continue;
    if (Math.hypot(next.x - b.x, next.z - b.z) < 3) continue;
    if (Math.abs(next.y - b.y) > 0.08) continue;
    if (prev.y + 0.02 < b.y) continue;
    a.y = b.y;
  }
}

/** A short diagonal stub is the pipe leaving its lane by an inch. Square it onto the lane. */
function squareStubs(points: Vec3[]): void {
  for (let guard = 0; guard < 8; guard++) {
    let moved = false;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = Math.abs(b.x - a.x);
      const dy = Math.abs(b.y - a.y);
      const dz = Math.abs(b.z - a.z);
      if (dx > 0.3 && dx < 1.6 && dz > 6 && dy < 2 && Math.abs(a.x - b.x) > 0.05) {
        a.x = b.x;
        moved = true;
      }
      // A wall run a few hundredths steeper than the horizontal band is still a horizontal. Pull it back in.
      if (dz <= 0.45 && dx > 0.4 && dy > dx * (1 / 12) && dy < dx * 0.2) {
        const sign = Math.sign(a.y - b.y) || 1;
        a.y = b.y + sign * dx * (1 / 12 + 0.02);
        moved = true;
      }
      if (classifySegment(a, b) !== "diagonal") continue;
      if (dx < 2.2 && dz < 2.2 && dy > 0.8) {
        points.splice(i, 0, v(a.x, b.y, a.z));
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
}

/** A horizontal about-face is two fittings fighting. The trap's U is vertical, so it stays. */
function dropReversals(points: Vec3[]): void {
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    if (Math.abs(b.y - a.y) > 1 || Math.abs(c.y - b.y) > 1) continue;
    const back = (b.x - a.x) * (c.x - b.x) < -0.4 && Math.abs(b.z - a.z) < 0.5 && Math.abs(c.z - b.z) < 0.5;
    if (!back) continue;
    points.splice(i, 1);
    i--;
  }
}

/** A point that leaves the cavity and comes straight back is a spike, not a fitting. */
function dropSpikes(project: Project, points: Vec3[], size: Nominal): void {
  const depth = wallThickness(project.wall);
  const face = project.wall.faceIn;
  const cavity = cavityCenterZ(project, size);
  const outside = (z: number) => z < face - 0.2 || z > face + depth + 0.2;
  const inCavity = (z: number) => Math.abs(z - cavity) < 1.1;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const point = points[i];
    const next = points[i + 1];
    if (!outside(point.z) || !inCavity(next.z)) continue;
    if (Math.abs(next.x - point.x) > 0.4 || Math.abs(next.y - point.y) > 0.8) continue;
    if (Math.abs(prev.z - cavity) > 1.4) continue;
    points.splice(i, 1);
    i--;
  }
}

/** Plan clearance around the stack: both hubs, the pipe gap, and one quarter-bend leg. */
function stackZone(project: Project, size: Nominal): { x: number; z: number; keep: number } {
  const stack = project.runs.find((run) => run.id === "air-stack");
  const stackSize = (stack?.size as Nominal) ?? 2;
  const fit = sizeRow("quarter-bend", String(size), project.material)?.centerToEnd ?? 2.5;
  return {
    x: stack?.points[0]?.x ?? project.stack.alongIn,
    z: stack?.points[0]?.z ?? 0,
    keep: hubOutsideDiameter(stackSize) / 2 + hubOutsideDiameter(size) / 2 + Math.max(project.pipeClearanceIn, 0.25) + fit,
  };
}

/**
 * Square corners in the joists make a long flat tail. A 45° across the bay is shorter,
 * so the same fall meets the slope band. The cut stays downstream of the last existing hole.
 */
function shortcutTail(points: Draft[]): Draft[] {
  let lastHole = -1;
  for (let i = 0; i < points.length; i++) if (points[i].hole) lastHole = i;
  const head = points.slice(0, Math.max(lastHole, 0) + 1);
  const tail = points.slice(head.length - 1);
  if (tail.length < 3) return points;
  const end = tail[tail.length - 1];
  let corner = -1;
  for (let i = tail.length - 2; i >= 1; i--) {
    const dx1 = Math.abs(tail[i].x - tail[i - 1].x);
    const dz1 = Math.abs(tail[i].z - tail[i - 1].z);
    const dx2 = Math.abs(tail[i + 1].x - tail[i].x);
    const dz2 = Math.abs(tail[i + 1].z - tail[i].z);
    if (dx1 + dz1 < 0.5 || dx2 + dz2 < 0.5) continue;
    const axis1 = dx1 >= dz1 ? "x" : "z";
    const axis2 = dx2 >= dz2 ? "x" : "z";
    if (axis1 !== axis2) {
      corner = i;
      break;
    }
  }
  if (corner < 1) return points;
  const b = tail[corner];
  const outX = end.x - b.x;
  const outZ = end.z - b.z;
  if (Math.abs(outX) > 0.5 && Math.abs(outZ) > 0.5) return points;
  const cut = Math.hypot(outX, outZ);
  if (cut < 6) return points;
  const prev = tail[corner - 1];
  const incomingZ = Math.abs(b.z - prev.z) >= Math.abs(b.x - prev.x);
  let originIndex = corner - 1;
  for (let i = corner; i >= 1; i--) {
    const dx = Math.abs(tail[i].x - tail[i - 1].x);
    const dz = Math.abs(tail[i].z - tail[i - 1].z);
    if (dx + dz < 0.5) continue;
    const along = incomingZ ? dz >= dx : dx >= dz;
    if (!along) break;
    originIndex = i - 1;
  }
  const origin = tail[originIndex];
  const inLen = Math.hypot(b.x - origin.x, b.z - origin.z);
  if (inLen < cut) return points;
  const step = Math.hypot(b.x - prev.x, b.z - prev.z) || 1;
  const start45: Draft = {
    x: b.x - ((b.x - prev.x) / step) * cut,
    y: b.y,
    z: b.z - ((b.z - prev.z) / step) * cut,
    level: "joist",
    hole: false,
  };
  return [...head, ...tail.slice(1, originIndex + 1), start45, { ...end, level: "joist", hole: end.hole }];
}

/** A horizontal run in the wall falls toward the drop. Joist elevations are already solved. */
function slopeWall(drafts: Draft[]): void {
  for (let i = drafts.length - 2; i >= 0; i--) {
    const here = drafts[i];
    const next = drafts[i + 1];
    if (here.level === "joist") continue;
    const plan = Math.hypot(next.x - here.x, next.z - here.z);
    if (plan < 0.5) continue;
    const minY = next.y + (0.25 * plan) / 12;
    if (here.y < minY) here.y = minY;
  }
}

/**
 * The host is too high where the branch first meets it. Step downstream, at most a short tie,
 * to where the host has the fall for a 22.5° roll, and jog there in z before turning in.
 */
function slideDownstream(points: Vec3[], host: Vec3[]): boolean {
  if (points.length < 2 || host.length < 2) return false;
  const prev = points[points.length - 2];
  const end = points[points.length - 1];
  let start = 1;
  let bestGap = Infinity;
  for (let i = 1; i < host.length; i++) {
    const prox = segmentProximity(host[i - 1], host[i], end, end);
    if (prox.gap < bestGap) {
      bestGap = prox.gap;
      start = i;
    }
  }
  if (bestGap > 3) return false;
  let walked = 0;
  for (let i = start; i < host.length; i++) {
    const a = i === start ? end : host[i - 1];
    const b = host[i];
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(span / 2));
    for (let s = 1; s <= steps; s++) {
      walked += span / steps;
      if (walked > 18) return false;
      const t = s / steps;
      const at = v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      if (prev.y - at.y < 0.21) continue;
      const dx = Math.abs(at.x - prev.x);
      const dz = Math.abs(at.z - prev.z);
      points.pop();
      if (dx > 0.8 && dz > 0.8) points.push(v(prev.x, prev.y, at.z));
      points.push(at);
      return true;
    }
  }
  return false;
}

function assignJoist(project: Project, drafts: Draft[], tieY: number, size: Nominal): { broken?: string; tooLong?: boolean } {
  const first = drafts.findIndex((point) => point.level === "joist");
  if (first < 0) return {};
  let last = first;
  for (let i = drafts.length - 1; i >= 0; i--) {
    if (drafts[i].level === "joist") {
      last = i;
      break;
    }
  }
  const cut = shortcutTail(drafts.slice(first, last + 1));
  drafts.splice(first, last - first + 1, ...cut);
  const chain = drafts.slice(first, first + cut.length);
  if (chain.length < 2) {
    if (chain[0]) chain[0].y = tieY;
    return {};
  }
  const fromEnd: number[] = new Array(chain.length).fill(0);
  for (let i = chain.length - 2; i >= 0; i--) {
    fromEnd[i] = fromEnd[i + 1] + Math.hypot(chain[i + 1].x - chain[i].x, chain[i + 1].z - chain[i].z);
  }
  const holes = holePins(project, chain, size, fromEnd);
  if (!holes.length) {
    // An eighth inch per foot is the minimum for 3" and it sits the pipe below a branch
    // that has to stay in a drilled hole. A quarter inch would hold it above that hole
    // and the branch could not roll in. The slope rule marks the eighth as amber.
    for (let i = 0; i < chain.length; i++) chain[i].y = tieY + (0.125 * fromEnd[i]) / 12;
    return {};
  }
  // The holes were drilled first. The centerline takes their elevation and falls
  // toward the tie. A quarter-inch grade that misses the hole is not a route.
  const pins = [{ dist: 0, y: tieY, id: "tie" }, ...holes].sort((a, b) => a.dist - b.dist);
  const yAtDist = (dist: number) => {
    if (dist <= pins[0].dist) return pins[0].y;
    for (let i = 1; i < pins.length; i++) {
      const prev = pins[i - 1];
      const pin = pins[i];
      if (dist <= pin.dist + 1e-6) {
        const span = pin.dist - prev.dist;
        const t = span < 1e-6 ? 0 : (dist - prev.dist) / span;
        return prev.y + (pin.y - prev.y) * t;
      }
    }
    return pins[pins.length - 1].y;
  };
  const climb = pins.find((pin, index) => index > 0 && pin.y < pins[index - 1].y - 0.5);
  // The roll into the tie is the drop. Holding the nearest hole's elevation up to that
  // fitting leaves the fall the wye needs; sloping the last inches down to the tie first
  // arrives flat and the roll has nothing to fall through.
  const nearestHole = pins.find((pin) => pin.id !== "tie");
  const reserve = nearestHole?.dist ?? 0;
  for (let i = 0; i < chain.length; i++) {
    const tiePoint = i === chain.length - 1;
    chain[i].y = tiePoint ? tieY : yAtDist(Math.max(fromEnd[i], reserve));
  }
  if (climb && climb.id !== "tie") {
    return { broken: `${climb.id} is below the downstream pipe, so the run would have to climb` };
  }
  return {};
}

/** Existing joist holes the finished centerline actually passes through, including a 45 the search drew after the lanes. */
function passedHoles(project: Project, points: Vec3[], size: Nominal): string[] {
  const along = project.floor.runAxis;
  const perp = along === "x" ? "z" : "x";
  const half = joistThickness(project.floor) / 2;
  const need = holeDiameter(size, project.holeClearanceIn);
  const ids: string[] = [];
  for (const hole of project.existingHoles ?? []) {
    if (hole.member !== "joist" || hole.diameterIn + 1e-6 < need) continue;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const span = b[perp] - a[perp];
      const t = Math.abs(span) < 0.35 ? 0 : (hole.center[perp] - a[perp]) / span;
      if (t < -0.02 || t > 1.02) continue;
      if (Math.abs(a[perp] - hole.center[perp]) > half + 0.5 && Math.abs(b[perp] - hole.center[perp]) > half + 0.5 && (t < 0 || t > 1)) continue;
      const clamped = Math.max(0, Math.min(1, t));
      const yAt = a.y + (b.y - a.y) * clamped;
      const alongAt = a[along] + (b[along] - a[along]) * clamped;
      if (Math.abs(yAt - hole.center.y) <= 0.5 && Math.abs(alongAt - hole.center[along]) <= 0.5 && Math.abs(hole.center[perp] - (a[perp] + (b[perp] - a[perp]) * clamped)) <= half + 0.5) {
        ids.push(hole.id);
        break;
      }
    }
  }
  return ids;
}

function holePins(project: Project, chain: Draft[], size: Nominal, fromEnd: number[]): { dist: number; y: number; id: string }[] {
  const pins: { dist: number; y: number; id: string }[] = [];
  const half = 0.75;
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1];
    const b = chain[i];
    if (Math.abs(b.x - a.x) < 0.4) continue;
    for (const hole of project.existingHoles ?? []) {
      if (hole.member !== "joist") continue;
      if (hole.diameterIn + 1e-6 < PIPE_OD[size] + project.holeClearanceIn) continue;
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x);
      if (hole.center.x <= lo + 0.2 || hole.center.x >= hi - 0.2) continue;
      const t = (hole.center.x - a.x) / (b.x - a.x);
      const z = a.z + (b.z - a.z) * t;
      if (Math.abs(z - hole.center.z) > 0.5) continue;
      if (Math.abs(hole.center.x - hole.center.x) > half + 2) continue;
      const distAt = fromEnd[i - 1] + (fromEnd[i] - fromEnd[i - 1]) * t;
      pins.push({ dist: distAt, y: hole.center.y, id: hole.id });
    }
  }
  return pins;
}

function legalTakeoffs(graph: LaneGraph, fixture: LaneFixture, drain: Placed): LaneNode[] {
  const max = fixture.kind === "water-closet" ? UPC_TRAP_ARM.waterClosetMaxIn : UPC_TRAP_ARM.maxIn[drain.size];
  const min = fixture.kind === "water-closet" ? 0 : UPC_TRAP_ARM.minIn[drain.size];
  // The standpipe is upstream of the weir. Measuring from the fixture makes that inlet look like a legal arm.
  const weir = fixture.kind === "clothes-washer" ? trapWeir(drain.points) : undefined;
  const origin = weir ? stationOf(drain.points, { id: "weir", level: "wall", bay: "", x: weir.x, y: weir.y, z: weir.z }) : 0;
  const out: LaneNode[] = [];
  for (const id of drain.nodes) {
    const node = graph.nodes.get(id);
    if (!node || node.level === "stack") continue;
    const along = stationOf(drain.points, node) - (Number.isFinite(origin) ? origin : 0);
    if (along + 0.4 < min || along > max + 0.4) continue;
    out.push(node);
  }
  return out.slice(0, 12);
}

/** Developed length along the drain to the closest point to a lane node. */
function stationOf(points: Vec3[], node: LaneNode): number {
  let best = Infinity;
  let station = 0;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const len = Math.hypot(abx, aby, abz);
    const t = len < 1e-6 ? 0 : Math.max(0, Math.min(1, ((node.x - a.x) * abx + ((node.y ?? a.y) - a.y) * aby + (node.z - a.z) * abz) / (len * len)));
    const gap = Math.hypot(a.x + abx * t - node.x, a.y + aby * t - (node.y ?? a.y), a.z + abz * t - node.z);
    if (gap < best) {
      best = gap;
      station = walked + len * t;
    }
    walked += len;
  }
  return best < 4 ? station : Infinity;
}

function fillet(points: Vec3[], keepLast: boolean, joists: number[] = []): Vec3[] {
  if (points.length < 3) return points;
  const out: Vec3[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = out[out.length - 1];
    const b = points[i];
    const c = points[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const bcx = c.x - b.x;
    const bcy = c.y - b.y;
    const bcz = c.z - b.z;
    const lab = Math.hypot(abx, aby, abz);
    const lbc = Math.hypot(bcx, bcy, bcz);
    const planA = Math.hypot(abx, abz);
    const planB = Math.hypot(bcx, bcz);
    const horizontal = planA > Math.abs(aby) && planB > Math.abs(bcy);
    const dot = abx * bcx + abz * bcz;
    const crosses = (p: Vec3, q: Vec3) => joists.some((center) => center > Math.min(p.x, q.x) + 0.4 && center < Math.max(p.x, q.x) - 0.4);
    const belowFloor = b.y < 1 && c.y < 1;
    const lastCorner = keepLast && i === points.length - 2;
    if (belowFloor || lastCorner || crosses(a, b) || crosses(b, c) || !horizontal || lab < 1.4 || lbc < 1.4 || dot > 0.25 * planA * planB) {
      out.push(b);
      continue;
    }
    const cut = Math.min(4.2, lab * 0.85, lbc * 0.85, lab - 1.6, lbc - 1.6);
    if (cut < 1.2) {
      out.push(b);
      continue;
    }
    out.push(v(b.x - (abx / lab) * cut, b.y - (aby / lab) * cut, b.z - (abz / lab) * cut));
    out.push(v(b.x + (bcx / lbc) * cut, b.y + (bcy / lbc) * cut, b.z + (bcz / lbc) * cut));
  }
  out.push(points[points.length - 1]);
  return clean(out);
}

function clean(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) continue;
    const last = out[out.length - 1];
    const prev = out[out.length - 2];
    if (last && dist(last, point) < 0.2) continue;
    if (last && prev && dist(last, point) < 1.2) {
      const abx = last.x - prev.x;
      const abz = last.z - prev.z;
      const bcx = point.x - last.x;
      const bcz = point.z - last.z;
      const colinear = Math.abs(abx * bcz - abz * bcx) < 0.4 * Math.hypot(abx, abz) * Math.hypot(bcx, bcz);
      if (colinear) {
        out[out.length - 1] = point;
        continue;
      }
    }
    out.push(point);
  }
  return out;
}

/** Index of the trap's low point: a drop of more than an inch that the pipe climbs back out of. */
function trapBottomIndex(points: Vec3[]): number {
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].y < points[i - 1].y - 1.05 && points.slice(i + 1, i + 5).some((point) => point.y > points[i].y + 1.05)) return i;
  }
  return -1;
}

/**
 * The trap weir sits one catalog inlet-to-bottom above the U.
 * Legalize drops the collinear vertex, so the weir is a station on the standpipe, not a corner.
 */
function trapWeir(points: Vec3[]): Vec3 {
  const bottom = trapBottomIndex(points);
  if (bottom < 0) return points[0];
  const inlet = points[bottom - 1];
  const weirY = Math.min(inlet.y - 1, points[bottom].y + 4.75);
  return { x: points[bottom].x, y: weirY, z: points[bottom].z };
}

/**
 * Where the vent leaves: the downstream end of the first trap-arm run.
 * A later horizontal, still at that height, is the drain past the vent and is not part of the arm.
 */
function trapTakeoff(points: Vec3[]): Vec3 {
  const bottom = trapBottomIndex(points);
  if (bottom < 0) return points[0];
  let i = bottom;
  while (i + 1 < points.length && points[i + 1].y <= points[bottom].y + 0.35) i++;
  while (
    i + 1 < points.length &&
    points[i + 1].y > points[i].y + 0.6 &&
    Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z) < 0.8
  ) {
    i++;
  }
  const tee = points[i];
  const next = points[i + 1];
  if (!next) return tee;
  const plan = Math.hypot(next.x - tee.x, next.z - tee.z);
  const rise = Math.abs(next.y - tee.y);
  if (plan > rise && plan > 1) return next;
  return tee;
}

function highTee(points: Vec3[], outletY: number): Vec3 {
  let tee = points[0];
  for (const point of points) {
    if (point.y < outletY - 1.2) break;
    tee = point;
  }
  return tee;
}

/** A vertex on the P-trap U, or the inlet and outlet that form it. Legalize must not straighten that dip. */
function holdsTrap(points: Vec3[], index: number): boolean {
  const lo = Math.max(1, index - 2);
  const hi = Math.min(points.length - 1, index + 2);
  for (let k = lo; k < hi; k++) {
    if (points[k].y < points[k - 1].y - 1.05 && points.slice(k + 1, k + 4).some((point) => point.y > points[k].y + 1.05)) return true;
  }
  return false;
}

/** Wall horizontals of a foot or more hold 1/4 in/ft. The joist chain and the trap U stay as the router set them. */
function enforceWallSlope(points: Vec3[]): void {
  for (let i = points.length - 2; i >= 1; i--) {
    if (holdsTrap(points, i) || holdsTrap(points, i + 1)) continue;
    const a = points[i];
    const b = points[i + 1];
    if (Math.min(a.y, b.y) < 1) continue;
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    if (plan < 12) continue;
    const need = b.y + (0.25 * plan) / 12;
    if (a.y + 1e-4 < need) a.y = need;
  }
}

/**
 * A turn inside a fitting's center-to-end of a stud is bored at the hub, and a 2" hub
 * does not fit a 3.5" stud once the hole is off center. Slide the turn along the run
 * so the stud sees the barrel.
 */
/**
 * An elbow whose hub reaches into an existing hole sizes that hole as the hub.
 * A 2" hub does not fit a 2.50" hole that the barrel fills exactly, so the elbow
 * slides off the joist and the straight pipe uses the hole.
 */
function pullHubsOffTightHoles(project: Project, points: Vec3[], size: Nominal): void {
  if (points.length < 3) return;
  const sweep = sizeRow("long-sweep", String(size), project.material)?.centerToEnd ?? 3.25;
  const reach = sweep + 0.2;
  const barrel = holeDiameter(size, project.holeClearanceIn);
  const hub = hubOutsideDiameter(size) + project.holeClearanceIn;
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  const studs = studCenters(project.wall);
  const hitsStud = (at: number) => studs.some((center) => Math.abs(at - center) < 0.75 + radius + 1);
  for (let i = 1; i < points.length - 1; i++) {
    if (holdsTrap(points, i) || points[i].y > 1) continue;
    const turn = points[i];
    const prev = points[i - 1];
    const next = points[i + 1];
    for (const center of joistCenters(project.floor)) {
      const hole = (project.existingHoles ?? []).find(
        (item) => item.member === "joist" && Math.abs(item.center[axis] - center) <= half + 0.4 && item.diameterIn + 1e-6 >= barrel && item.diameterIn + 1e-6 < hub,
      );
      if (!hole) continue;
      const toward = Math.sign(center - turn[axis]);
      if (toward === 0) continue;
      const face = center - toward * half;
      const gap = (turn[axis] - face) * -toward;
      if (gap + 0.05 >= reach) continue;
      const crossing = [prev, next].find((point) => Math.sign(point[axis] - turn[axis]) === toward && Math.abs(point[axis] - turn[axis]) > gap);
      if (!crossing) continue;
      const away = -toward;
      let dest = turn[axis] + away * (reach - gap + 0.15);
      if (hitsStud(dest)) {
        let at = dest;
        for (let step = 0; step < 40 && hitsStud(at); step++) at += away * 0.25;
        if (hitsStud(at)) continue;
        dest = at;
      }
      const saved = points.map((point) => v(point.x, point.y, point.z));
      for (let k = 0; k < points.length; k++) {
        if (Math.abs(points[k][axis] - turn[axis]) > 0.15) continue;
        const moved = v(points[k].x, points[k].y, points[k].z);
        moved[axis] = dest;
        points[k] = moved;
      }
      let bad = false;
      for (let k = 1; k < points.length; k++) {
        const a = points[k - 1];
        const b = points[k];
        if (classifySegment(a, b) === "diagonal") bad = true;
        if ((a[axis] - center) * (b[axis] - center) > 0) continue;
        const plan = Math.hypot(b.x - a.x, b.z - a.z);
        if (plan < 12) continue;
        const up = Math.sign(a[axis] - center) === away ? a : b;
        const down = up === a ? b : a;
        const need = down.y + (0.26 * plan) / 12;
        const delta = Math.max(0, need - up.y);
        if (delta > 1e-4) {
          up.y = need;
          const index = points.indexOf(up);
          for (let j = 0; j < index; j++) {
            if (points[j].y < project.floor.topIn + 0.4) points[j].y += delta;
          }
        }
        const span = Math.abs(down[axis] - up[axis]);
        const yAt = up.y + (Math.abs(center - up[axis]) / Math.max(span, 0.01)) * (down.y - up.y);
        if (Math.abs(yAt - hole.center.y) > 0.45) bad = true;
      }
      if (freshJoistBores(project, points, size).length > freshJoistBores(project, saved, size).length) bad = true;
      if (bad) {
        for (let k = 0; k < points.length; k++) points[k] = saved[k];
      }
    }
  }
}

function pullHubsOffStuds(project: Project, points: Vec3[], size: Nominal): void {
  const studs = studCenters(project.wall);
  if (studs.length < 1 || points.length < 3) return;
  const sweep = sizeRow("long-sweep", String(size), project.material)?.centerToEnd ?? 3.25;
  const tee = sizeRow("san-tee", String(size), project.material);
  const reach = Math.max(sweep, tee?.run ?? 0, tee?.branch ?? 0) + 0.45;
  const radius = PIPE_OD[size] / 2;
  const need = 0.75 + radius + 1;
  for (let i = 1; i < points.length - 1; i++) {
    if (holdsTrap(points, i)) continue;
    if (points[i].y < 2) continue;
    const angle = deflection(points[i - 1], points[i], points[i + 1]);
    if (angle < 34) continue;
    const turn = points[i];
    // Sliding x on a leg that changes z makes a diagonal. Leave those corners where the stub put them.
    if (Math.abs(points[i - 1].z - turn.z) > 0.4 || Math.abs(points[i + 1].z - turn.z) > 0.4) continue;
    const stud = studs.find((center) => Math.abs(turn.x - center) < need);
    if (stud === undefined) continue;
    const neighbors = [points[i - 1], points[i + 1]];
    const left = Math.min(neighbors[0].x, neighbors[1].x);
    const right = Math.max(neighbors[0].x, neighbors[1].x);
    if (right - left < need) continue;
    const dir = turn.x >= stud ? 1 : -1;
    let next = stud + dir * Math.max(reach, need);
    if (next <= left + 0.8 || next >= right - 0.8) next = dir > 0 ? left + Math.max(need, 1) : right - Math.max(need, 1);
    if (next <= left + 0.5 || next >= right - 0.5) continue;
    if (Math.abs(next - stud) + 0.05 < need) continue;
    const partner = neighbors.findIndex((point) => Math.abs(point.x - turn.x) < 0.3 && Math.abs(point.z - turn.z) < 0.3);
    const saved = points[i];
    const savedPartner = partner >= 0 ? { ...neighbors[partner] } : undefined;
    points[i] = v(next, turn.y, turn.z);
    if (partner >= 0) {
      const at = i - 1 + partner * 2;
      points[at] = v(next, points[at].y, points[at].z);
    }
    const moved = partner >= 0 ? i - 1 + partner * 2 : -1;
    const far = partner === 0 ? i - 2 : partner === 1 ? i + 2 : -1;
    const partnerDiagonal =
      moved >= 0 && far >= 0 && far < points.length && classifySegment(points[Math.min(far, moved)], points[Math.max(far, moved)]) === "diagonal";
    const diagonal =
      classifySegment(points[i - 1], points[i]) === "diagonal" ||
      classifySegment(points[i], points[i + 1]) === "diagonal" ||
      partnerDiagonal;
    if (diagonal) {
      points[i] = saved;
      if (partner >= 0 && savedPartner) {
        const at = i - 1 + partner * 2;
        points[at] = v(savedPartner.x, savedPartner.y, savedPartner.z);
      }
    }
  }
}

function toRun(placed: Placed): RunSpec {
  const end = placed.points[placed.points.length - 1];
  return {
    id: placed.id,
    name: placed.name,
    service: placed.service,
    size: placed.size,
    points: placed.points,
    armFrom: placed.service === "drain" && !placed.id.endsWith("-arm") ? trapWeir(placed.points) : undefined,
    search: {
      mode: placed.service === "vent" ? "vent-to-stack" : "drain-to-stack",
      from: placed.points[0],
      joinY: end?.y ?? 0,
      target: end,
      locked: true,
    },
    entryLimit: placed.entryLimit,
  };
}

/**
 * Turn a diagonal that is not a 45 into an axis run plus a 45, drop kinks the catalog cannot fit,
 * and give a swept turn enough centerline. A path that is already legal is left alone.
 */
function legalizePath(points: Vec3[]): Vec3[] {
  if (points.length < 3 || !needsLegalize(points)) return points.map((point) => v(point.x, point.y, point.z));
  const squared = squarePath(points);
  const turned = dropBadTurns(squared);
  const lengthened = lengthenShort(turned);
  return clean(dropShortLegs(lengthened));
}

/** Centerline an eighth bend needs at 45°, and a long-sweep at 90°. A 45 is not stretched out to a quarter bend. */
function bendLeg(angle: number): number {
  return angle < 67 ? 1.55 : 3.25;
}

function needsLegalize(points: Vec3[]): boolean {
  const last = points.length - 1;
  const trailingWye = last >= 1 && classifySegment(points[last - 1], points[last]) === "offset45";
  for (let i = 1; i < points.length; i++) {
    if (dist(points[i - 1], points[i]) < 0.2) continue;
    if (i === last && trailingWye) continue;
    if (classifySegment(points[i - 1], points[i]) === "diagonal") return true;
  }
  for (let i = 1; i < points.length - 1; i++) {
    if (trailingWye && i === last - 1) continue;
    const angle = deflection(points[i - 1], points[i], points[i + 1]);
    if (angle < 11) continue;
    if (angle < 34 || angle > 112) return true;
    const need = bendLeg(angle);
    if (dist(points[i - 1], points[i]) < need || dist(points[i], points[i + 1]) < need) return true;
  }
  return false;
}

function squarePath(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = out[out.length - 1];
    const b = points[i];
    if (dist(a, b) < 0.2) continue;
    if (classifySegment(a, b) !== "diagonal") {
      out.push(v(b.x, b.y, b.z));
      continue;
    }
    const dy = b.y - a.y;
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    // A drop that also runs in plan becomes a vertical, then a horizontal at 1/4 in/ft.
    // Landing the vertical at the far elevation leaves that horizontal flat.
    if (Math.abs(dy) > 0.8 && plan > 0.8 && a.y > b.y + (0.25 * plan) / 12 + 0.8) {
      const mid = v(a.x, b.y + (0.25 * plan) / 12, a.z);
      if (dist(a, mid) > 0.4) out.push(mid);
      out.push(v(b.x, b.y, b.z));
      continue;
    }
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const adx = Math.abs(dx);
    const adz = Math.abs(dz);
    const sx = Math.sign(dx) || 1;
    const sz = Math.sign(dz) || 1;
    if (adx > 0.8 && adz > 0.8) {
      const leg = Math.min(adx, adz);
      const mid = v(a.x + sx * leg, a.y, a.z + sz * leg);
      const plan1 = leg * Math.SQRT2;
      const plan2 = Math.hypot(b.x - mid.x, b.z - mid.z);
      const total = plan1 + plan2;
      mid.y = a.y + (b.y - a.y) * (total > 0.1 ? plan1 / total : 0.5);
      if (dist(a, mid) > 0.4 && classifySegment(a, mid) !== "diagonal") out.push(mid);
    } else {
      const first: "x" | "z" = adx >= adz ? "x" : "z";
      const mid = v(a.x, a.y, a.z);
      mid[first] = b[first];
      const plan1 = Math.abs(b[first] - a[first]);
      const plan2 = first === "x" ? adz : adx;
      const total = plan1 + plan2;
      mid.y = a.y + (b.y - a.y) * (total > 0.1 ? plan1 / total : 1);
      if (dist(a, mid) > 0.4 && classifySegment(a, mid) !== "diagonal") out.push(mid);
    }
    out.push(v(b.x, b.y, b.z));
  }
  return out;
}

function deflection(a: Vec3, b: Vec3, c: Vec3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = c.z - b.z;
  const lab = Math.hypot(abx, aby, abz);
  const lbc = Math.hypot(bcx, bcy, bcz);
  if (lab < 0.2 || lbc < 0.2) return 0;
  const dot = (abx * bcx + aby * bcy + abz * bcz) / (lab * lbc);
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}

function dropBadTurns(points: Vec3[]): Vec3[] {
  if (points.length < 3) return points;
  const out: Vec3[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = out[out.length - 1];
    const b = points[i];
    const c = points[i + 1];
    const angle = deflection(a, b, c);
    if (holdsTrap(points, i)) {
      out.push(b);
      continue;
    }
    const along = Math.abs(c.z - a.z) > 18 && Math.abs(c.z - a.z) + 0.5 >= Math.abs(c.x - a.x);
    if (!along && (angle < 34 || angle > 112) && dist(a, c) > 0.4 && classifySegment(a, c) !== "diagonal") continue;
    out.push(b);
  }
  out.push(points[points.length - 1]);
  return out;
}

function lengthenShort(points: Vec3[]): Vec3[] {
  if (points.length < 3) return points;
  const out = points.map((point) => v(point.x, point.y, point.z));
  for (let i = 1; i < out.length - 1; i++) {
    const a = out[i - 1];
    const b = out[i];
    const c = out[i + 1];
    const lab = dist(a, b);
    const lbc = dist(b, c);
    const angle = deflection(a, b, c);
    if (angle < 34 || angle > 112) continue;
    if (holdsTrap(out, i)) continue;
    if (i === out.length - 2 && classifySegment(b, c) === "offset45") continue;
    const room = bendLeg(angle);
    const want = room + 0.25;
    if (lab >= room && lbc >= room) continue;
    if (lbc < room && lab - (want - lbc) >= room) {
      const need = want - lbc;
      out[i] = v(b.x + ((a.x - b.x) / lab) * need, b.y + ((a.y - b.y) / lab) * need, b.z + ((a.z - b.z) / lab) * need);
    } else if (lab < room && lbc - (want - lab) >= room) {
      const need = want - lab;
      out[i] = v(b.x + ((c.x - b.x) / lbc) * need, b.y + ((c.y - b.y) / lbc) * need, b.z + ((c.z - b.z) / lbc) * need);
    }
  }
  return out;
}

function dropShortLegs(points: Vec3[]): Vec3[] {
  let current = points;
  for (let guard = 0; guard < 6; guard++) {
    let changed = false;
    const next: Vec3[] = [current[0]];
    for (let i = 1; i < current.length - 1; i++) {
      const a = next[next.length - 1];
      const b = current[i];
      const c = current[i + 1];
      if (holdsTrap(current, i)) {
        next.push(b);
        continue;
      }
      if (i === current.length - 2 && classifySegment(b, c) === "offset45") {
        next.push(b);
        continue;
      }
      const turn = deflection(a, b, c);
      const room = bendLeg(turn);
      if ((dist(a, b) < room || dist(b, c) < room) && dist(a, c) >= room && classifySegment(a, c) !== "diagonal" && turn < 100) {
        changed = true;
        continue;
      }
      next.push(b);
    }
    next.push(current[current.length - 1]);
    current = next;
    if (!changed) break;
  }
  return current;
}

/** Keep each dry vent's plan and raise its horizontal, so the risers are tall and the ties stay where they already cleared. */
function liftVent(points: Vec3[], y: number): Vec3[] {
  const out = points.map((point) => v(point.x, point.y, point.z));
  let top = -1;
  for (let i = 1; i < out.length; i++) {
    const plan = Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
    if (plan < 0.6 && out[i].y > out[i - 1].y + 2) top = i;
  }
  if (top < 0) return out;
  for (let i = top; i < out.length; i++) if (out[i].y < y) out[i].y = y;
  return out;
}

/**
 * The lavatory ties the closet under the wall instead of the shower.
 * Each fixture then keeps its own drain. The run stays off the stack and off the shower's line.
 */
function separateLavatory(drains: Placed[], project: Project): void {
  const lav = drains.find((run) => /lavatory/i.test(run.name));
  const closet = drains.find((run) => /closet|water closet/i.test(run.name));
  if (!lav || !closet || lav.points.length < 2 || !closet.points.length) return;
  const cavity = cavityCenterZ(project, lav.size);
  const floor = project.floor.topIn;
  const kept: Vec3[] = [];
  for (const point of lav.points) {
    kept.push(v(point.x, point.y, point.z));
    if (point.y < floor - 1 && Math.abs(point.z - cavity) < 1.2) break;
  }
  const low = kept[kept.length - 1];
  const host = closet.points.reduce((best, point) => (point.z < best.z ? point : best));
  // Step away from the wall before crossing, so the pipe clears the stack.
  const dir = Math.sign(host.z - low.z) || 1;
  const awayZ = low.z + dir * 6;
  const yAway = low.y - (0.25 * 6) / 12;
  const step = v(low.x, yAway, awayZ);
  const dx = Math.abs(host.x - low.x);
  const mid = v(host.x, yAway - (0.25 * dx) / 12, awayZ);
  const dz = Math.abs(host.z - awayZ);
  const end = v(host.x, mid.y - (0.25 * dz) / 12, host.z);
  lav.points = clean([...kept, step, mid, end]);
}

/** Orthogonal tie when the lane search has no path. The fixture stays on the drawing and on the main. */
function fallbackDrain(
  project: Project,
  fixture: LaneFixture,
  placed: Placed[],
): { placed: Placed; edges: LaneEdge[]; broken?: string; tooLong?: boolean; conflict?: boolean; nodePoint: Map<string, number> } | null {
  const main = project.runs.find((run) => run.id === "main-drain");
  if (!main || main.points.length < 2) return null;
  const host =
    project.routeOptions?.group === "bath" && fixture.kind === "clothes-washer"
      ? placed.find((run) => run.service === "drain" && /shower|tub|bathtub|lavatory/i.test(run.name))
      : undefined;
  const hostPoints = host?.points ?? main.points;
  const target = closestOn(hostPoints, { x: fixture.at.x, y: fixture.at.y, z: fixture.at.z });
  const cavity = cavityCenterZ(project, fixture.drainSize);
  const face = project.wall.faceIn + wallThickness(project.wall);
  const points: Vec3[] = [];
  if (fixture.outlet === "wall") {
    const y0 = fixture.kind === "clothes-washer" ? fixture.floodRimIn : fixture.at.y;
    const roomZ = cavity + Math.sign(face - cavity || 1) * 4.5;
    const x1 = target.x;
    points.push(v(fixture.at.x, y0, roomZ), v(fixture.at.x, y0, cavity));
    if (Math.abs(x1 - fixture.at.x) > 0.6) points.push(v(x1, y0 - (0.25 * Math.abs(x1 - fixture.at.x)) / 12, cavity));
    const low = Math.min(y0 - 4, target.y + 1);
    points.push(v(x1, low, cavity));
    if (Math.abs(target.z - cavity) > 0.6) points.push(v(target.x, target.y, target.z));
    else points.push(v(target.x, target.y, target.z));
  } else {
    points.push(v(fixture.at.x, Math.max(fixture.at.y, target.y + 1), fixture.at.z));
    if (Math.abs(target.x - fixture.at.x) > 0.6) points.push(v(target.x, target.y + 0.4, fixture.at.z));
    points.push(v(target.x, target.y, target.z));
  }
  const shaped = legalizePath(clean(points));
  snapOnto(shaped, hostPoints);
  if (shaped.length < 2) return null;
  if (!newJoistBoresAllowed(project, fixture.allowJoist)) {
    const graded = gradeOntoExistingHoles(project, shaped, fixture.drainSize);
    const use = graded ?? shaped;
    const fresh = freshJoistBores(project, use, fixture.drainSize);
    if (fresh.length) {
      if (!routeRefusal.has(fixture.fixtureId)) routeRefusal.set(fixture.fixtureId, joistRefusal(fixture.name, fresh));
      return null;
    }
    if (graded) {
      shaped.length = 0;
      shaped.push(...graded);
    }
  }
  const id = `${fixture.fixtureId}-drain`;
  const tie = shaped[shaped.length - 1];
  let entryLimit: string | undefined;
  if (tie && hostIsHorizontal(hostPoints, tie) && hostPoints.some((point, index) => index > 0 && segmentProximity(hostPoints[index - 1], point, tie, tie).gap < 1.6)) {
    const ceiling = project.floor.topIn - PIPE_OD[fixture.drainSize] / 2 - 1;
    const pins = (project.existingHoles ?? []).map((hole) => hole.center);
    const held = shaped.map((point) => v(point.x, point.y, point.z));
    const members = buildMembers(project);
    const pitched = commitEntryRoll(shaped, ceiling, pins, (line) => !crossings(project, line, members).some((item) => item.reason === "angle"), {
      material: project.material,
      size: fixture.drainSize,
    });
    const bored = Boolean(pitched) && !newJoistBoresAllowed(project, fixture.allowJoist) && freshJoistBores(project, shaped, fixture.drainSize).length > 0;
    if (!pitched || pitched.rollDeg < 22.5 || bored) {
      shaped.length = 0;
      shaped.push(...held);
      const hostName = host?.name ?? "the main drain";
      if (!routeRefusal.has(fixture.fixtureId)) {
        routeRefusal.set(
          fixture.fixtureId,
          `${fixture.name} has no valid route. The branch would enter ${hostName} below 22.5° above horizontal, and the bay does not have the fall for a 22.5° roll.`,
        );
      }
      return null;
    }
    if (pitched.rollDeg < 45) entryLimit = pitched.why ?? "A 45° roll does not fit between this pipe and the host, so the branch is rolled 22.5°.";
  }
  clearPlateEdge(project, shaped, fixture.drainSize);
  if (host) drainHost.set(id, host.name);
  else drainHost.set(id, "main drain");
  return {
    placed: { id, name: `${fixture.name} drain`, size: fixture.drainSize, service: "drain", nodes: [], points: shaped, entryLimit },
    edges: [],
    nodePoint: new Map(),
  };
}

/**
 * The closet's dry vent. The wet arm stays under the floor and reaches the wall off the stack.
 * The vent itself rises in the cavity, then turns once it is 6" above the flood rim.
 */
function closetDryVent(
  project: Project,
  fixture: LaneFixture,
  drain: Placed,
): { placed: Placed; edges: LaneEdge[]; arm?: Placed } | null {
  const stack = project.runs.find((run) => run.id === "air-stack");
  if (!stack || !drain.points.length) return null;
  const cavity = cavityCenterZ(project, fixture.ventSize);
  const stackX = stack.points[0].x;
  const stackR = PIPE_OD[(stack.size as Nominal) ?? 2] / 2;
  const riseX = stackX + stackR + PIPE_OD[fixture.ventSize] / 2 + project.pipeClearanceIn + 4;
  const buried = drain.points.filter((point) => point.y < project.floor.topIn - 1);
  const takeoff = (buried.length ? buried : drain.points).reduce((best, point) =>
    Math.abs(point.z - fixture.at.z) < Math.abs(best.z - fixture.at.z) ? point : best,
  );
  const dx = Math.abs(riseX - takeoff.x);
  const dz = Math.abs(cavity - takeoff.z);
  const y1 = takeoff.y - (0.25 * dx) / 12;
  const y2 = y1 - (0.25 * dz) / 12;
  const armPoints = clean([v(takeoff.x, takeoff.y, takeoff.z), v(riseX, y1, takeoff.z), v(riseX, y2, cavity)]);
  const minY = fixture.floodRimIn + 6;
  const ventRaw = [v(riseX, y2, cavity), v(riseX, minY, cavity), v(stackX, minY, stack.points[0].z)];
  const points = clean(ventRaw);
  if (points.length < 2) return null;
  const arm =
    armPoints.length >= 2
      ? {
          id: `${fixture.fixtureId}-arm`,
          name: `${fixture.name} vent arm`,
          size: fixture.ventSize,
          service: "drain" as const,
          nodes: [],
          points: armPoints,
        }
      : undefined;
  return {
    placed: {
      id: `${fixture.fixtureId}-vent`,
      name: `${fixture.name} vent`,
      size: fixture.ventSize,
      service: "vent",
      nodes: [],
      points,
      ventTie: arm ? arm.points[arm.points.length - 1] : points[0],
    },
    edges: [],
    arm,
  };
}

/** A rise at the trap arm and a horizontal in the cavity when the vent search has no path. */
function fallbackVent(
  project: Project,
  fixture: LaneFixture,
  drain: Placed,
  vents: Placed[],
): { placed: Placed; edges: LaneEdge[]; arm?: Placed } | null {
  const stack = project.runs.find((run) => run.id === "air-stack");
  if (!stack || stack.points.length < 2) return null;
  const outletY = fixture.kind === "clothes-washer" ? fixture.floodRimIn : fixture.outlet === "wall" ? fixture.at.y : drain.points[0]?.y ?? fixture.at.y;
  let tee = drain.points[0] ?? fixture.at;
  if (fixture.kind === "clothes-washer") {
    tee = trapTakeoff(drain.points);
  } else if (fixture.outlet === "wall") {
    for (const point of drain.points) {
      if (point.y < outletY - 1.2) break;
      tee = point;
    }
  } else {
    tee = drain.points.reduce((best, point) => (Math.abs(point.z) < Math.abs(best.z) ? point : best), drain.points[0]);
  }
  const minY = Math.max(fixture.floodRimIn + 6, tee.y);
  const depth = wallThickness(project.wall);
  const inWall = tee.z >= project.wall.faceIn - 0.2 && tee.z <= project.wall.faceIn + depth + 0.2;
  const cavity = fixture.outlet === "wall" && inWall ? tee.z : cavityCenterZ(project, fixture.ventSize);
  const host = vents.find((vent) => vent.points.some((point) => point.y + 0.2 >= minY));
  const hostPoint = host?.points.find((point) => point.y + 0.2 >= minY);
  const stackX = stack.points[0].x;
  const stackR = PIPE_OD[(stack.size as Nominal) ?? 2] / 2;
  // Meet the stack at flood rim + 6, on this fixture's side. Climbing to the top of the stack
  // would be a second pipe through the top plate.
  const side = Math.sign(tee.x - stackX) || 1;
  const tieX = hostPoint?.x ?? stackX + side * stackR;
  const tieZ = hostPoint?.z ?? stack.points[0].z;
  const tieY = hostPoint ? Math.max(minY, hostPoint.y) : minY;
  const raw = [
    v(tee.x, tee.y, tee.z),
    ...(inWall ? [] : [v(tee.x, tee.y, cavity)]),
    v(tee.x, tieY, cavity),
    v(tieX, tieY, cavity),
    v(tieX, tieY, tieZ),
  ];
  const points = legalizePath(fillet(clean(raw), true));
  finishVent(project, points, fixture.ventSize);
  if (points.length < 2) return null;
  return {
    placed: {
      id: `${fixture.fixtureId}-vent`,
      name: `${fixture.name} vent`,
      size: fixture.ventSize,
      service: "vent",
      nodes: [],
      points,
      ventTie: points[0],
    },
    edges: [],
    arm: undefined,
  };
}

function specFor(fixture: LaneFixture, drains: Placed[], vents: Placed[], wetVentId?: string): FixtureSpec | undefined {
  const drain = drains.find((item) => item.id === `${fixture.fixtureId}-drain`);
  const vent = vents.find((item) => item.id === `${fixture.fixtureId}-vent`) ?? (wetVentId ? vents.find((item) => item.id === wetVentId) : undefined);
  // A fixture the router could not place stays on the project, so the check counts it and the rule names it.
  if (!drain) {
    return {
      id: fixture.fixtureId,
      name: fixture.name,
      kind: fixture.kind,
      occupancy: "private",
      drainRunId: `${fixture.fixtureId}-drain`,
      ventTie: fixture.at,
      floodRimIn: fixture.floodRimIn,
      outlet: fixture.outlet,
      allowJoist: fixture.allowJoist,
    };
  }
  return {
    id: fixture.fixtureId,
    name: fixture.name,
    kind: fixture.kind,
    occupancy: "private",
    drainRunId: drain.id,
    ventRunId: vent?.id,
    ventTie: wetVentId ? (drain.points[drain.points.length - 1] ?? drain.points[0]) : (vent?.ventTie ?? vent?.points[0] ?? drain.points[0]),
    floodRimIn: fixture.floodRimIn,
    outlet: fixture.outlet,
    allowJoist: fixture.allowJoist,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
