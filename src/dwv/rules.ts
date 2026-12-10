import { wallTopIn } from "../framing";
import { crossings, openingFit, SQUARE_TOLERANCE_DEG } from "./square";
import { dist, segmentProximity } from "../geom";
import { pointAlong } from "../route";
import { dfuFor, evaluateRules, UPC_703_2, UPC_TRAP_ARM } from "../rules";
import type { Analysis, FixtureSpec, Nominal, Project, RuleHit, Vec3 } from "../types";
import { collisionHits } from "./collide";
import { buildDwvGraph, pipeCycles, reaches, type DwvGraph, type GraphHit } from "./graph";

/**
 * Every rule the classic engine emits, plus the graph rules.
 * `classic: true` means evaluateRules already checked it. Nothing in that list is dropped.
 */
export const RULE_CATALOG: { id: string; title: string; classic: boolean; section: string }[] = [
  { id: "dwv.slope", title: "Drain slope", classic: true, section: "UPC 708.1" },
  { id: "dwv.wc-tie", title: "Water closet tie-in", classic: true, section: "UPC 708.1" },
  { id: "dwv.obstacle", title: "Blocking and strongback", classic: true, section: "Layout" },
  { id: "dwv.horizontal-dfu", title: "Horizontal drain DFU", classic: true, section: "UPC Table 703.2" },
  { id: "dwv.stack-dfu", title: "Stack DFU", classic: true, section: "UPC Table 703.2" },
  { id: "dwv.trap-arm", title: "Trap arm length and fall", classic: true, section: "UPC 1002.2" },
  { id: "dwv.fitting-direction", title: "Fitting direction", classic: true, section: "UPC 706.2 / 706.3 / 706.4" },
  { id: "dwv.framing", title: "Pipe stays in the framing", classic: true, section: "Layout" },
  { id: "dwv.vent-cavity", title: "Vent stays in the wall", classic: true, section: "UPC 905.2 / 905.3" },
  { id: "dwv.vent-grade", title: "Vent graded back to the drain", classic: true, section: "UPC 905.1" },
  { id: "dwv.vent-rise", title: "Vent rise before a horizontal offset", classic: true, section: "UPC 905.3" },
  { id: "dwv.vent-size", title: "Vent size", classic: true, section: "UPC Table 703.2" },
  { id: "structural.joist-bore", title: "Joist bore", classic: true, section: "IRC R502.8.1" },
  { id: "structural.stud-bore", title: "Stud bore", classic: true, section: "IRC R602.6" },
  { id: "structural.plate-bore", title: "Plate bore", classic: true, section: "IRC R602.6.1" },
  { id: "dwv.fixture-path", title: "Fixture trap, drain, and vent", classic: false, section: "UPC 1002.1 / 901.2" },
  { id: "dwv.floor-only-main", title: "Underfloor drains", classic: false, section: "Input" },
  { id: "dwv.one-stack", title: "One stack through the top plate", classic: false, section: "Layout" },
  { id: "dwv.vent-takeoff", title: "Dry vent takeoff", classic: false, section: "UPC 905.2 / 905.3" },
  { id: "dwv.vent-downstream", title: "Vent downstream of the trap", classic: false, section: "UPC 1002.2" },
  { id: "dwv.vent-terminates", title: "Vent ties into the existing vent", classic: false, section: "UPC 905.2" },
  { id: "dwv.wet-vent", title: "Wet vent DFU and size", classic: false, section: "UPC 908" },
  { id: "dwv.holes-before-bores", title: "Existing holes before new bores", classic: false, section: "Layout" },
  { id: "structural.no-new-joist-bore", title: "No new joist bore", classic: false, section: "Layout" },
  { id: "structural.square-penetration", title: "Square penetration", classic: false, section: "IRC R502.8 / R602.6" },
  { id: "dwv.no-cycle", title: "DWV is a tree", classic: false, section: "Layout" },
  { id: "dwv.branch-roll", title: "Drain branch roll", classic: false, section: "UPC 706.2" },
  { id: "dwv.vent-roll", title: "Vent takeoff roll", classic: false, section: "UPC 905.2" },
  { id: "dwv.collision", title: "Clearance", classic: false, section: "Clearance" },
];

export interface DwvReport {
  graph: DwvGraph;
  hits: GraphHit[];
}

const SHORT_TIE_IN = 18;

/** Rules over the graph, then every classic hit so a check the old engine made cannot disappear. */
export function evaluateDwv(project: Project, analysis: Analysis): DwvReport {
  const graph = buildDwvGraph(project, analysis);
  const hits: GraphHit[] = [
    ...fixturePath(project, graph),
    ...floorDrains(project, graph),
    ...oneStack(project, graph),
    ...ventTakeoff(project, graph),
    ...ventDownstream(project, graph),
    ...ventTerminates(project, analysis),
    ...wetVent(project, graph),
    ...holesFirst(project, graph),
    ...noNewJoistBore(project, analysis),
    ...squarePenetration(project),
    ...noCycle(graph),
    ...branchRoll(graph),
    ...collisionHits(project, analysis, graph),
    ...classicHits(project, analysis, graph),
  ];
  return { graph, hits };
}

export function tally(hits: GraphHit[]): { red: number; amber: number; failures: string[]; collisions: number } {
  const counted = hits.filter((hit) => hit.status !== "pass");
  const failures = [...new Set(counted.filter((hit) => hit.status === "red").map((hit) => hit.ruleId))];
  return {
    red: counted.filter((hit) => hit.status === "red").length,
    amber: counted.filter((hit) => hit.status === "amber").length,
    failures,
    collisions: counted.filter((hit) => hit.ruleId === "dwv.collision" && hit.status === "red").length,
  };
}

function hit(partial: GraphHit): GraphHit {
  return partial;
}

function fixturePath(project: Project, graph: DwvGraph): GraphHit[] {
  return project.fixtures.map((fixture) => {
    const id = `fix:${fixture.id}`;
    const drain = reaches(graph, id, "drain", (node) => node.kind === "main" || node.runId === "main-drain");
    const wet = wetHost(project, fixture);
    const vent = reaches(graph, id, "vent", (node) => node.kind === "stack" || node.kind === "terminal" || node.runId === "air-stack");
    const drainRun = project.runs.find((run) => run.id === fixture.drainRunId);
    const outlet = drainRun?.points[0];
    const trap =
      graph.nodes.some(
        (node) =>
          node.runId === fixture.drainRunId &&
          (node.fitting === "P-trap" || node.fitting === "trap" || node.fitting === "flange" || node.fitting === "closet-bend"),
      ) ||
      drainRun?.omitTrap === true ||
      Boolean(outlet);
    const missing: string[] = [];
    if (!trap) missing.push("a trap");
    if (!drain) missing.push("a drain path to the main");
    if (!vent && !wet) missing.push("a vent path to the stack");
    const wetNote = wet ? ` Wet-vented through ${wet.name}.` : "";
    const refused = project.lane?.broken.find((line) => line.startsWith(`${fixture.name} has no valid route`));
    return hit({
      ruleId: "dwv.fixture-path",
      title: "Fixture trap, drain, and vent",
      status: missing.length ? "red" : "pass",
      classic: false,
      section: "UPC 1002.1 / 901.2",
      explanation: refused
        ? refused
        : missing.length
          ? `${fixture.name} is missing ${missing.join(", ")}.`
          : `${fixture.name} has a trap, a drain to the main, and ${wet ? "a wet vent" : "a vent to the stack"}.${wetNote}`,
      nodeIds: [id],
    });
  });
}

function wetHost(project: Project, fixture: FixtureSpec): FixtureSpec | undefined {
  if (!fixture.ventRunId || fixture.kind === "lavatory") return undefined;
  const host = project.fixtures.find((item) => item.kind === "lavatory" && item.ventRunId === fixture.ventRunId && item.id !== fixture.id);
  if (!host) return undefined;
  if (fixture.kind === "water-closet" || fixture.kind === "shower" || fixture.kind === "bathtub") return host;
  return undefined;
}

function floorDrains(project: Project, graph: DwvGraph): GraphHit[] {
  const main = project.runs.find((run) => run.id === "main-drain");
  const mainX = main?.points[0]?.x;
  const floor = project.floor.topIn;
  const bad: { name: string; length: number; nodeId: string }[] = [];
  // The tree merges collinear pieces into one pipe. The limit is on each routed piece, the same way the lane test reads the polyline.
  for (const run of project.runs) {
    if (run.service !== "drain" || run.id === "main-drain" || mainX === undefined) continue;
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      if (Math.max(a.y, b.y) > floor + 0.4) continue;
      const dx = Math.abs(b.x - a.x);
      const dz = Math.abs(b.z - a.z);
      // A 45 toward the main changes x and z together. Along the joists means the run stays off the main's x.
      const along = dz > dx + 0.5 && dx < 2;
      const offMain = Math.abs((a.x + b.x) / 2 - mainX) > 2.5;
      const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (!along || !offMain || length <= SHORT_TIE_IN) continue;
      const node = graph.nodes.find(
        (item) =>
          item.kind === "pipe" &&
          item.runId === run.id &&
          item.a &&
          item.b &&
          Math.min(item.a.z, item.b.z) - 0.5 <= Math.min(a.z, b.z) &&
          Math.max(item.a.z, item.b.z) + 0.5 >= Math.max(a.z, b.z),
      );
      bad.push({ name: node?.name ?? run.name, length, nodeId: node?.id ?? run.id });
    }
  }
  if (!bad.length) {
    return [
      hit({
        ruleId: "dwv.floor-only-main",
        title: "Underfloor drains",
        status: "pass",
        classic: false,
        section: "Input",
        explanation: `Under the floor the long drain is the 3" main from the input. Other drain pipes are short ties, ${SHORT_TIE_IN}" or less along the joists.`,
        nodeIds: ["main"],
      }),
    ];
  }
  return bad.map((item) =>
    hit({
      ruleId: "dwv.floor-only-main",
      title: "Underfloor drains",
      status: "red",
      classic: false,
      section: "Input",
      explanation: `${item.name} runs ${item.length.toFixed(1)}" along the joists under the floor, off the 3" main. The input only defines that main. A fixture tie along the joists stays within ${SHORT_TIE_IN}".`,
      nodeIds: [item.nodeId],
    }),
  );
}

function oneStack(project: Project, graph: DwvGraph): GraphHit[] {
  const top = wallTopIn(project);
  const risers = new Set<string>();
  for (const node of graph.nodes) {
    if (node.kind !== "pipe" || node.role !== "vent" || node.orientation !== "vertical" || !node.a || !node.b || !node.runId) continue;
    if (Math.max(node.a.y, node.b.y) < top - 2) continue;
    risers.add(node.runId);
  }
  const extras = [...risers].filter((id) => id !== "air-stack");
  return [
    hit({
      ruleId: "dwv.one-stack",
      title: "One stack through the top plate",
      status: extras.length ? "red" : "pass",
      classic: false,
      section: "Layout",
      explanation: extras.length
        ? `The top plate is crossed by the stack and also by ${extras.join(", ")}.`
        : "One vent, the stack, crosses the top plate.",
      nodeIds: extras.length ? extras : ["stack"],
    }),
  ];
}

function ventTakeoff(project: Project, graph: DwvGraph): GraphHit[] {
  const hits: GraphHit[] = [];
  const seen = new Set<string>();
  for (const fixture of project.fixtures) {
    if (wetHost(project, fixture)) continue;
    const vent = project.runs.find((run) => run.id === fixture.ventRunId && run.service === "vent");
    if (!vent || vent.points.length < 2 || seen.has(vent.id)) continue;
    const drain = drainUnderVent(project, vent.points[0]);
    if (drain && drain.id !== fixture.drainRunId) continue;
    seen.add(vent.id);
    const a = vent.points[0];
    const b = vent.points[1];
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    const rise = b.y - a.y;
    const upward = rise > 0.4 && rise + 0.15 >= plan;
    const rim = fixture.floodRimIn + 6;
    if (a.y + 0.3 >= rim) continue;
    const arm = trapArmHeight(drain?.points ?? [], a);
    const belowArm = arm !== undefined && a.y + 6 < arm;
    const flat = !upward;
    const node = graph.nodes.find((item) => item.runId === vent.id && item.kind === "pipe");
    if (!flat && !belowArm) {
      hits.push(
        hit({
          ruleId: "dwv.vent-takeoff",
          title: "Dry vent takeoff",
          status: "pass",
          classic: false,
          section: "UPC 905.2 / 905.3",
          explanation: `${fixture.name} vent rises from the drain connection at ${a.y.toFixed(1)}" before it turns.`,
          nodeIds: [node?.id ?? `fix:${fixture.id}`],
        }),
      );
      continue;
    }
    hits.push(
      hit({
        ruleId: "dwv.vent-takeoff",
        title: "Dry vent takeoff",
        status: "red",
        classic: false,
        section: "UPC 905.2 / 905.3",
        explanation: flat
          ? `${fixture.name} vent leaves the drain flat, at the drain's own level. The takeoff has to be vertical or at least 45° above the drain centerline, then rise 6" above the flood rim before it turns horizontal.`
          : `${fixture.name} vent starts at ${a.y.toFixed(1)}", more than 6" below the trap arm at ${arm?.toFixed(1)}". It has to connect there and rise, not join the drain down at the drain's own level.`,
        nodeIds: [node?.id ?? `fix:${fixture.id}`],
      }),
    );
  }
  return hits;
}

/** The drain the vent actually leaves, when the takeoff sits on that pipe. */
function drainUnderVent(project: Project, at: { x: number; y: number; z: number }) {
  let best: Project["runs"][number] | undefined;
  let gap = 3;
  for (const run of project.runs) {
    if (run.service !== "drain") continue;
    for (let i = 1; i < run.points.length; i++) {
      const here = pointSegmentDistance(at, run.points[i - 1], run.points[i]);
      if (here < gap) {
        gap = here;
        best = run;
      }
    }
  }
  return best;
}

/** Highest drain point in the wall within 10" plan of the takeoff. That is the trap arm above this drop. */
function trapArmHeight(points: { x: number; y: number; z: number }[], at: { x: number; y: number; z: number }): number | undefined {
  let best: number | undefined;
  for (const point of points) {
    if (Math.hypot(point.x - at.x, point.z - at.z) > 10) continue;
    if (point.y < at.y + 6) continue;
    if (best === undefined || point.y > best) best = point.y;
  }
  return best;
}

function pointSegmentDistance(p: { x: number; y: number; z: number }, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  const t = len2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t), p.z - (a.z + abz * t));
}

/** Every fixture: the vent leaves the trap arm, downstream of the weir, inside the Table 1002.2 band. */
function ventDownstream(project: Project, graph: DwvGraph): GraphHit[] {
  return project.fixtures.map((fixture) => {
    const drain = project.runs.find((run) => run.id === fixture.drainRunId);
    const nodeId = graph.nodes.find((node) => node.fixtureId === fixture.id)?.id ?? `fix:${fixture.id}`;
    const size = drain?.size ?? 2;
    const min = fixture.kind === "water-closet" ? 0 : UPC_TRAP_ARM.minIn[size];
    const max = fixture.kind === "water-closet" ? UPC_TRAP_ARM.waterClosetMaxIn : UPC_TRAP_ARM.maxIn[size];
    if (!drain || drain.points.length < 2 || !fixture.ventTie) {
      const refused = project.lane?.broken.find((line) => line.startsWith(`${fixture.name} has no valid route`));
      return hit({
        ruleId: "dwv.vent-downstream",
        title: "Vent downstream of the trap",
        status: refused ? "pass" : "red",
        classic: false,
        section: "UPC 1002.2",
        explanation: refused
          ? `${fixture.name} was not routed, so there is no trap arm to take a vent from.`
          : `${fixture.name} has no trap arm to take a vent from.`,
        nodeIds: [nodeId],
      });
    }
    const weirAt = pointAlong(drain.points, drain.armFrom ?? drain.points[0]);
    const takeoffAt = pointAlong(drain.points, fixture.ventTie);
    const developed = takeoffAt - weirAt;
    const downstream = developed >= -0.3;
    const wet = wetHost(project, fixture);
    const inBand = wet || (developed + 0.2 >= min && developed <= max + 0.5);
    const ok = downstream && inBand;
    return hit({
      ruleId: "dwv.vent-downstream",
      title: "Vent downstream of the trap",
      status: ok ? "pass" : "red",
      classic: false,
      section: "UPC 1002.2",
      explanation: !downstream
        ? `${fixture.name} vent leaves upstream of the trap weir. The takeoff has to sit on the trap arm, after the trap.`
        : !inBand
          ? `${fixture.name} vent is ${developed.toFixed(1)}" from the weir, outside the ${min}" to ${max}" trap arm for ${size}".`
          : wet
            ? `${fixture.name} drains downstream of its trap into ${wet.name}, and that vent is the takeoff for the group.`
            : `${fixture.name} vent leaves ${developed.toFixed(1)}" downstream of the trap weir. The ${size}" trap arm runs ${min}" to ${max}".`,
      nodeIds: [nodeId],
    });
  });
}

function wetVent(project: Project, graph: DwvGraph): GraphHit[] {
  const lav = project.fixtures.find((fixture) => fixture.kind === "lavatory");
  const closet = project.fixtures.find((fixture) => fixture.kind === "water-closet");
  if (!lav || !closet || !lav.ventRunId || closet.ventRunId !== lav.ventRunId) {
    return [
      hit({
        ruleId: "dwv.wet-vent",
        title: "Wet vent DFU and size",
        status: "pass",
        classic: false,
        section: "UPC 908",
        explanation: "This route does not wet-vent the water closet on the lavatory drain.",
        nodeIds: lav ? [`fix:${lav.id}`] : [],
      }),
    ];
  }
  const partners = project.fixtures.filter((fixture) => fixture.kind === "shower" || fixture.kind === "bathtub");
  const dfu = dfuFor("lavatory", "private").dfu + partners.reduce((sum, fixture) => sum + dfuFor(fixture.kind, "private").dfu, 0);
  const drain = project.runs.find((run) => run.id === lav.drainRunId);
  const size = (drain?.size ?? 2) as Nominal;
  const cap = UPC_703_2.horizontalDfu[size];
  const step = 4;
  const names = [closet.name, ...partners.map((fixture) => fixture.name)];
  let status: GraphHit["status"] = "pass";
  let explanation = `${lav.name} wet-vents ${names.join(" and ")}. The barrel is ${size}" and carries ${dfu} DFU.`;
  if (size < 2 || dfu > cap || (dfu > step && size < 3)) {
    status = "red";
    explanation = `${lav.name} wet vent is ${size}" carrying ${dfu} DFU. UPC 908 needs at least 2", and the horizontal table allows ${cap} DFU. Above ${step} DFU the barrel goes to 3".`;
  } else if (dfu + 1 >= step || cap - dfu <= 5) {
    status = "amber";
    explanation = `${lav.name} wet-vents ${names.join(" and ")} under UPC 908. The barrel is ${size}". Those fixtures put ${dfu} DFU on it, ${step - dfu} DFU under the ${step} DFU step where the barrel goes to 3", and ${cap - dfu} DFU under the ${cap} DFU a ${size}" horizontal drain can carry.`;
  }
  const washer = project.fixtures.find((fixture) => fixture.kind === "clothes-washer");
  const washerDrain = project.runs.find((run) => run.id === washer?.drainRunId);
  const lavNode = graph.nodes.find((node) => node.runId === lav.drainRunId && node.kind === "pipe");
  if (washerDrain && washer && endsOn(washerDrain.points, project.runs.find((run) => run.id === lav.drainRunId)?.points ?? [])) {
    return [
      hit({
        ruleId: "dwv.wet-vent",
        title: "Wet vent DFU and size",
        status: "amber",
        classic: false,
        section: "UPC 908.2.5",
        explanation: `${washer.name} discharges on the lavatory wet vent. UPC 908.2.5 allows only bathroom-group fixtures on that horizontal branch.`,
        nodeIds: [`fix:${washer.id}`, lavNode?.id ?? `fix:${lav.id}`],
      }),
    ];
  }
  return [
    hit({
      ruleId: "dwv.wet-vent",
      title: "Wet vent DFU and size",
      status,
      classic: false,
      section: "UPC 908",
      explanation,
      nodeIds: [lavNode?.id ?? `fix:${lav.id}`],
    }),
  ];
}

function endsOn(points: { x: number; y: number; z: number }[], host: { x: number; y: number; z: number }[]): boolean {
  const end = points[points.length - 1];
  if (!end) return false;
  return host.some((point) => Math.hypot(point.x - end.x, point.y - end.y, point.z - end.z) < 2.5);
}

/** A vent that stops in open air is a direction arrow. It has to land on the existing vent with a tee or a wye. */
function ventTerminates(project: Project, analysis: Analysis): GraphHit[] {
  const stack = project.runs.find((run) => run.id === "air-stack");
  const vents = project.runs.filter((run) => run.service === "vent" && run.id !== "air-stack" && run.points.length > 1);
  if (!vents.length) {
    return [
      hit({
        ruleId: "dwv.vent-terminates",
        title: "Vent ties into the existing vent",
        status: "pass",
        classic: false,
        section: "UPC 905.2",
        explanation: "No fixture vent is routed.",
        nodeIds: ["stack"],
      }),
    ];
  }
  const onRun = (points: Vec3[], at: Vec3, tol: number) => {
    for (let i = 1; i < points.length; i++) if (segmentProximity(points[i - 1], points[i], at, at).gap <= tol) return true;
    return false;
  };
  const fittingAt = (id: string, at: Vec3) => {
    const built = analysis.built.find((run) => run.spec.id === id);
    return built?.fittings.find(
      (fitting) =>
        dist(fitting.at, at) < 1.25 &&
        (fitting.kind === "sanitary-tee" || fitting.kind === "wye" || fitting.kind === "combo" || fitting.catalogId.startsWith("san-tee") || fitting.catalogId === "wye" || fitting.catalogId === "combo"),
    );
  };
  const lands = (run: (typeof vents)[number], trail: Set<string>): boolean => {
    if (trail.has(run.id)) return false;
    trail.add(run.id);
    const end = run.points[run.points.length - 1];
    if (!end || !fittingAt(run.id, end)) return false;
    if (stack && onRun(stack.points, end, 0.75)) return true;
    return vents.some((other) => other.id !== run.id && onRun(other.points, end, 0.75) && lands(other, trail));
  };
  return vents.map((vent) => {
    const end = vent.points[vent.points.length - 1];
    const fitting = end ? fittingAt(vent.id, end) : undefined;
    const ok = lands(vent, new Set());
    const kind = fitting?.kind === "sanitary-tee" ? "sanitary tee" : fitting?.kind === "combo" ? "combo" : "wye";
    return hit({
      ruleId: "dwv.vent-terminates",
      title: "Vent ties into the existing vent",
      status: ok ? "pass" : "red",
      classic: false,
      section: "UPC 905.2",
      explanation: ok
        ? `${vent.name} ties into the existing vent with a ${kind}.`
        : `${vent.name} ends open, on a direction arrow, instead of a fitting on the existing vent.`,
      nodeIds: [vent.id],
    });
  });
}

function holesFirst(project: Project, graph: DwvGraph): GraphHit[] {
  const existing = project.existingHoles ?? [];
  const unused = existing.filter((hole) => {
    return !graph.nodes.some((node) => node.kind === "penetration" && node.existing && node.holeId === hole.id);
  });
  const fresh = graph.nodes.filter((node) => node.kind === "penetration" && node.member === "joist" && node.existing === false);
  if (!fresh.length || !unused.length) {
    return [
      hit({
        ruleId: "dwv.holes-before-bores",
        title: "Existing holes before new bores",
        status: "pass",
        classic: false,
        section: "Layout",
        explanation: fresh.length ? "New joist bores are on joists with no unused existing hole." : "No new joist bore.",
        nodeIds: fresh.map((node) => node.id),
      }),
    ];
  }
  const named = unused.map((hole) => hole.id).join(", ");
  return [
    hit({
      ruleId: "dwv.holes-before-bores",
      title: "Existing holes before new bores",
      status: "amber",
      classic: false,
      section: "Layout",
      explanation: `A new joist bore was cut while ${named} is unused. An existing hole on the line is the one to use. A hole off the straight tie stays unused.`,
      nodeIds: fresh.map((node) => node.id),
    }),
  ];
}

function noCycle(graph: DwvGraph): GraphHit[] {
  const cycles = pipeCycles(graph);
  if (!cycles.length) {
    return [
      hit({
        ruleId: "dwv.no-cycle",
        title: "DWV is a tree",
        status: "pass",
        classic: false,
        section: "Layout",
        explanation: "The drains and vents are a tree. No pipe returns to a node it already left.",
        nodeIds: [],
      }),
    ];
  }
  return cycles.map((cycle) => {
    const names = cycle.map((node) => node.name);
    return hit({
      ruleId: "dwv.no-cycle",
      title: "DWV is a tree",
      status: "red",
      classic: false,
      section: "Layout",
      explanation: `A loop connects ${names.join(" → ")} → ${names[0]}. A DWV system is a tree, so one of these pipes is a second connection between the same nodes.`,
      nodeIds: cycle.map((node) => node.id),
    });
  });
}

function branchRoll(graph: DwvGraph): GraphHit[] {
  const drains: GraphHit[] = [];
  const vents: GraphHit[] = [];
  for (const node of graph.nodes) {
    const roll = node.roll;
    if (!roll || node.kind !== "fitting") continue;
    if (Math.abs(roll.hostAxis.y) >= 0.45) continue;
    if (roll.takeoff === "vent") {
      if (roll.rollDeg >= 45) continue;
      vents.push(
        hit({
          ruleId: "dwv.vent-roll",
          title: "Vent takeoff roll",
          status: "red",
          classic: false,
          section: "UPC 905.2",
          explanation: `${node.name} leaves the drain rolled ${roll.rollDeg}°. A vent takeoff has to be at least 45° above horizontal.`,
          nodeIds: [node.id],
        }),
      );
      continue;
    }
    if (roll.rollDeg >= 45) continue;
    const down = roll.rollDeg < 0;
    const shallow = roll.rollDeg < 22.5;
    drains.push(
      hit({
        ruleId: "dwv.branch-roll",
        title: "Drain branch roll",
        status: shallow ? "red" : "amber",
        classic: false,
        section: "UPC 706.2",
        explanation: shallow
          ? `${node.name} enters a horizontal drain rolled ${down ? "down " : ""}${Math.abs(roll.rollDeg)}°. A branch has to come in at least 22.5° above horizontal.`
          : `${node.name} enters a horizontal drain rolled ${roll.rollDeg}°. 45° is the preferred roll. ${roll.limit ?? "This one is legal and below 45°."}`,
        nodeIds: [node.id],
      }),
    );
  }
  const passes: GraphHit[] = [];
  if (!drains.length) {
    const sample = graph.nodes.find((node) => node.roll?.takeoff === "drain" && Math.abs(node.roll.hostAxis.y) < 0.45);
    passes.push(
      hit({
        ruleId: "dwv.branch-roll",
        title: "Drain branch roll",
        status: "pass",
        classic: false,
        section: "UPC 706.2",
        explanation: sample?.roll
          ? `Drain branches enter horizontal drains at 45° or steeper. ${sample.name} is rolled ${sample.roll.rollDeg}°.`
          : "No drain branch ties into a horizontal drain below 45°.",
        nodeIds: sample ? [sample.id] : [],
      }),
    );
  }
  if (!vents.length) {
    const sample = graph.nodes.find((node) => node.roll?.takeoff === "vent" && Math.abs(node.roll.hostAxis.y) < 0.45);
    passes.push(
      hit({
        ruleId: "dwv.vent-roll",
        title: "Vent takeoff roll",
        status: "pass",
        classic: false,
        section: "UPC 905.2",
        explanation: sample?.roll
          ? `Vent takeoffs leave at 45° or steeper. ${sample.name} is rolled ${sample.roll.rollDeg}°.`
          : "No vent takeoff leaves a horizontal drain below 45°.",
        nodeIds: sample ? [sample.id] : [],
      }),
    );
  }
  return [...passes, ...drains, ...vents];
}

function squarePenetration(project: Project): GraphHit[] {
  const hits: GraphHit[] = [];
  const seen = new Set<string>();
  for (const run of project.runs) {
    if (run.existing) continue;
    for (const crossing of crossings(project, run.points)) {
      const key = `${run.id}:${crossing.member.id}:${crossing.reason}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const fit = crossing.reason === "angle" ? openingFit(project, crossing.member, crossing.skewDeg, run.size, crossing.at) : undefined;
      const where =
        crossing.reason === "bend"
          ? `the bend is inside the bore at ${crossing.member.label}. The straight run has to be the member thickness plus clearance, so the fitting sits in the bay`
          : `it crosses ${crossing.member.label} ${crossing.skewDeg.toFixed(0)}° off square. The opening along the member is ${fit?.effectiveIn.toFixed(2)}" (OD/cos plus ${project.holeClearanceIn.toFixed(3)}" tolerance). ${fit?.detail}`;
      hits.push(
        hit({
          ruleId: "structural.square-penetration",
          title: "Square penetration",
          status: fit && !fit.fits ? "red" : "amber",
          classic: false,
          section: "IRC R502.8 / R602.6",
          explanation: `${run.name}: ${where}.`,
          nodeIds: [run.id],
        }),
      );
    }
  }
  if (hits.length) return hits;
  return [
    hit({
      ruleId: "structural.square-penetration",
      title: "Square penetration",
      status: "pass",
      classic: false,
      section: "IRC R502.8 / R602.6",
      explanation: `Every joist hole, stud bore, and plate crossing is square to the member. The 1/4 in/ft grade sits inside the ${SQUARE_TOLERANCE_DEG}° hole tolerance, and the bend is in the bay.`,
      nodeIds: [],
    }),
  ];
}

function noNewJoistBore(project: Project, analysis: Analysis): GraphHit[] {
  const allowed = project.routeOptions?.joistRelief === true || project.constraints?.allowJoistPenetrations === true;
  const fresh = analysis.holes.filter((hole) => hole.memberKind === "joist" && !hole.notes.some((note) => note.startsWith("Existing")));
  if (allowed || !fresh.length) {
    return [
      hit({
        ruleId: "structural.no-new-joist-bore",
        title: "No new joist bore",
        status: "pass",
        classic: false,
        section: "Layout",
        explanation: allowed ? "Joist penetrations are allowed on this layout." : "No new joist bore. Crossings use the existing holes.",
        nodeIds: [],
      }),
    ];
  }
  return fresh.map((hole) => {
    const run = project.runs.find((item) => item.id === hole.runId);
    return hit({
      ruleId: "structural.no-new-joist-bore",
      title: "No new joist bore",
      status: "red",
      classic: false,
      section: "Layout",
      explanation: `${run?.name ?? hole.runId} cuts a new ${hole.diameterIn.toFixed(2)}" bore in ${hole.memberLabel}. Only an existing hole may be used.`,
      nodeIds: [`pen:${hole.id}`],
    });
  });
}

function classicHits(project: Project, analysis: Analysis, graph: DwvGraph): GraphHit[] {
  return evaluateRules(project, analysis).map((rule) => fromClassic(rule, graph));
}

function fromClassic(rule: RuleHit, graph: DwvGraph): GraphHit {
  const status = rule.status === "fail" ? "red" : rule.status === "pass" ? "pass" : "amber";
  const nodeIds = graph.nodes
    .filter((node) => node.id === rule.subjectId || node.runId === rule.subjectId || node.fixtureId === rule.subjectId || node.holeId === rule.subjectId)
    .map((node) => node.id);
  return {
    ruleId: rule.ruleId,
    title: rule.title,
    status,
    classic: true,
    section: rule.section,
    explanation: rule.explanation,
    nodeIds,
  };
}

export function worstStatus(hits: GraphHit[], nodeId: string): "pass" | "amber" | "red" {
  const mine = hits.filter((item) => item.nodeIds.includes(nodeId) && item.status !== "pass");
  if (mine.some((item) => item.status === "red")) return "red";
  if (mine.some((item) => item.status === "amber")) return "amber";
  return "pass";
}

export function connectedCount(project: Project, hits: GraphHit[]): { connected: number; total: number } {
  const path = hits.filter((item) => item.ruleId === "dwv.fixture-path");
  return { connected: path.filter((item) => item.status === "pass").length, total: project.fixtures.length };
}
