import { holeDiameter, layingLength, PIPE_OD, sizeRow } from "./data/fittings";
import { lookupPrice } from "./data/prices";
import { buildMembers, joistDepth, perpAxis, stackAt, wallCenterPerp } from "./framing";
import { checkRouteFit, hubDepth } from "./route-fit";
import { conditionalDrainPath, drainPath, routingSlope } from "./grade";
import {
  add,
  angleDeg,
  dist,
  isVertical,
  len,
  lerp,
  mul,
  norm,
  polylineLength,
  segmentBox,
  segmentProximity,
  sub,
} from "./geom";
import type {
  BuiltRun,
  Crossing,
  DirClass,
  FittingUse,
  Hole,
  HoleStatus,
  Material,
  Member,
  Nominal,
  PartLine,
  PartsList,
  Project,
  RouteComparison,
  RouteOption,
  RouteScore,
  RunSpec,
  Segment,
  SlopeBudget,
  Vec3,
} from "./types";

export interface Chosen {
  catalogId: string;
  sizeKey: string;
  role: FittingUse["role"];
  note: string;
}

export function dirClass(inDir: Vec3, outDir: Vec3): DirClass {
  const a = isVertical(inDir) ? "V" : "H";
  const b = isVertical(outDir) ? "V" : "H";
  return `${a}-${b}` as DirClass;
}

function bendBucket(angle: number): 22.5 | 45 | 90 {
  if (angle < 34) return 22.5;
  if (angle < 67) return 45;
  return 90;
}

function onStack(project: Project, point: Vec3): boolean {
  const stack = stackAt(project, point.y);
  const along = project.wall.along;
  const perp = perpAxis(along);
  return Math.abs(point[along] - stack[along]) < 1.25 && Math.abs(point[perp] - stack[perp]) < 1.25;
}

/** Pick the fitting a turn or a stack branch wants. Code verdict is separate. */
export function chooseFitting(
  project: Project,
  run: RunSpec,
  dir: DirClass,
  angle: number,
  branch: boolean,
): Chosen {
  const stack = project.stack.size;
  const size = run.size;
  const reducing = size !== stack;
  const sizeKey = reducing ? `${stack}x${size}` : String(size);
  if (branch) {
    const approach = angle;
    if (approach > 30 && approach < 60) {
      return {
        catalogId: reducing ? "wye-reducing" : "wye",
        sizeKey: reducing ? `${stack}x${size}` : String(stack),
        role: "branch",
        note: "Branch enters the stack nearer 45°, so the takeoff is a wye.",
      };
    }
    return {
      catalogId: reducing ? "san-tee-reducing" : "san-tee",
      sizeKey: reducing ? sizeKey : String(stack),
      role: "branch",
      note: "Horizontal branch into a vertical stack.",
    };
  }
  const bucket = bendBucket(angle);
  if (run.service === "vent") {
    if (bucket === 90) {
      return { catalogId: "quarter-bend", sizeKey: String(size), role: "elbow", note: "Vent 90." };
    }
    if (bucket === 45) {
      return { catalogId: "eighth-bend", sizeKey: String(size), role: "elbow", note: "Vent 45." };
    }
    return { catalogId: "sixteenth-bend", sizeKey: String(size), role: "elbow", note: "Vent 22½." };
  }
  if (bucket === 22.5) {
    return { catalogId: "sixteenth-bend", sizeKey: String(size), role: "elbow", note: "Drainage 22½." };
  }
  if (bucket === 45) {
    return { catalogId: "eighth-bend", sizeKey: String(size), role: "elbow", note: "Drainage 45." };
  }
  if (dir === "V-H" && run.id.startsWith("wc")) {
    return {
      catalogId: "closet-bend",
      sizeKey: "3x4",
      role: "closet-bend",
      note: "Water closet turn from the flange down into the horizontal.",
    };
  }
  if (dir === "V-H") {
    return {
      catalogId: "long-sweep",
      sizeKey: String(size),
      role: "elbow",
      note: "Vertical turning to horizontal. Long sweep, not a short 90.",
    };
  }
  return {
    catalogId: "quarter-bend",
    sizeKey: String(size),
    role: "elbow",
    note: dir === "H-H" ? "90° on the flat." : "Horizontal turning to vertical.",
  };
}

export function buildOne(project: Project, spec: RunSpec): BuiltRun {
  const explicitEnd = spec.search?.target && spec.search.targetAxis;
  const segments: Segment[] = [];
  const fittings: FittingUse[] = [];
  for (let i = 1; i < spec.points.length; i++) {
    const a = spec.points[i - 1];
    const b = spec.points[i];
    if (dist(a, b) < 0.2) continue;
    let end = b;
    if (i === spec.points.length - 1 && spec.id !== "stack" && !explicitEnd && onStack(project, b)) {
      const approach = sub(b, a);
      const reach = len(approach);
      const stop = PIPE_OD[project.stack.size] / 2;
      if (reach > stop + 0.5) end = add(a, mul(norm(approach), reach - stop));
    }
    segments.push({
      id: `${spec.id}-s${i}`,
      runId: spec.id,
      service: spec.service,
      size: spec.size,
      a,
      b: end,
      index: segments.length,
    });
  }
  for (let i = 1; i < spec.points.length - 1; i++) {
    const incoming = sub(spec.points[i], spec.points[i - 1]);
    const outgoing = sub(spec.points[i + 1], spec.points[i]);
    if (len(incoming) < 0.2 || len(outgoing) < 0.2) continue;
    const dir = dirClass(incoming, outgoing);
    const angle = angleDeg(incoming, outgoing);
    // A reversal cannot be represented by a single catalog elbow.
    if (angle > 90 + 1e-7 || angle < 1e-7) continue;
    const chosen = chooseFitting(project, spec, dir, angle, false);
    fittings.push({
      id: `${spec.id}-f${i}`,
      catalogId: chosen.catalogId,
      runId: spec.id,
      sizeLabel: chosen.sizeKey,
      at: spec.points[i],
      dirClass: dir,
      angleDeg: angle,
      role: chosen.role,
      note: chosen.note,
    });
  }
  const last = spec.points[spec.points.length - 1];
  const prev = spec.points[spec.points.length - 2];
  if (last && prev && !explicitEnd && onStack(project, last) && spec.id !== "stack") {
    const approach = sub(last, prev);
    const dir = dirClass(approach, { x: 0, y: -1, z: 0 });
    const fromHoriz = (Math.asin(Math.min(1, Math.abs(approach.y) / Math.max(len(approach), 1e-6))) * 180) / Math.PI;
    const chosen = chooseFitting(project, spec, dir, fromHoriz, true);
    fittings.push({
      id: `${spec.id}-branch`,
      catalogId: chosen.catalogId,
      runId: spec.id,
      sizeLabel: chosen.sizeKey,
      at: last,
      dirClass: dir,
      angleDeg: fromHoriz,
      role: "branch",
      note: chosen.note,
    });
  }
  if (spec.id.startsWith("wc")) {
    fittings.push({
      id: `${spec.id}-flange`,
      catalogId: "closet-flange",
      runId: spec.id,
      sizeLabel: "4x3",
      at: spec.points[0],
      dirClass: "V-V",
      angleDeg: 0,
      role: "flange",
      note: "Closet flange at the floor.",
    });
  }
  return {
    spec,
    segments,
    fittings,
    lengthIn: polylineLength(spec.points),
    score: emptyScore(polylineLength(spec.points), fittings.length),
  };
}

function emptyScore(lengthIn: number, fittings: number): RouteScore {
  return { holes: 0, fittings, lengthIn, score: scoreValue(0, fittings, lengthIn), hardFails: 0 };
}

export function scoreValue(holes: number, fittings: number, lengthIn: number): number {
  return holes * 1000 + fittings * 10 + lengthIn * 0.01;
}

export function assessHole(
  project: Project,
  member: Member,
  center: Vec3,
  diameter: number,
): { status: HoleStatus; notes: string[]; offsetFromMidDepthIn: number; edgeTopIn: number; edgeBottomIn: number; edgeNearIn: number; edgeFarIn: number; alongIn: number } {
  const r = diameter / 2;
  const notes: string[] = [];
  let status: HoleStatus = "pass";
  const fail = (text: string) => {
    status = "fail";
    notes.push(text);
  };
  const warn = (text: string) => {
    if (status !== "fail") status = "warn";
    notes.push(text);
  };

  if (member.kind === "subfloor") {
    notes.push("Opening in the subfloor. The joist bore limits do not apply to the sheathing.");
    return metrics(member, center, r, project, status, notes);
  }

  if (member.kind === "joist" && member.engineered) {
    warn("I-joist holes follow the manufacturer's chart (IRC R502.8.2). The solid-sawn 1/3 rule is not applied.");
    return metrics(member, center, r, project, status, notes);
  }

  const m = metrics(member, center, r, project, status, notes);
  if (member.kind === "joist") {
    const maxDia = member.depthIn / 3;
    if (diameter > maxDia + 1e-6) {
      fail(`Hole ${diameter.toFixed(2)}" is larger than one-third of the ${member.depthIn}" depth (${maxDia.toFixed(2)}").`);
    }
    if (m.edgeTopIn < 2 - 1e-6 || m.edgeBottomIn < 2 - 1e-6) {
      fail(`Hole edge is ${Math.min(m.edgeTopIn, m.edgeBottomIn).toFixed(2)}" from the ${m.edgeTopIn < m.edgeBottomIn ? "top" : "bottom"}. Solid-sawn joists keep bored holes at least 2" off those edges.`);
    } else if (m.edgeTopIn < 2.5 || m.edgeBottomIn < 2.5) {
      warn(`Only ${Math.min(m.edgeTopIn, m.edgeBottomIn).toFixed(2)}" of wood left to the nearer edge. The 2" limit is close.`);
    }
    if (status === "pass" && notes.length === 0) notes.push("Within the solid-sawn bore window.");
  } else if (member.kind === "stud" || member.kind === "blocking") {
    const width = member.depthIn;
    const ratio = diameter / width;
    const edge = Math.min(m.edgeNearIn, m.edgeFarIn);
    if (edge < 0.625 - 1e-6) {
      fail(`Hole edge is ${edge.toFixed(2)}" from the face of the ${member.kind}. Bored holes stay at least 5/8" off the edge.`);
    }
    if (ratio > 0.6 + 1e-6) {
      fail(`Hole is ${(ratio * 100).toFixed(0)}% of the ${width}" stud depth. The bore limit is 60%.`);
    } else if (member.bearing && ratio > 0.4 + 1e-6) {
      warn(`Hole is ${(ratio * 100).toFixed(0)}% of a bearing stud. Over 40% means the stud is doubled, and no more than two doubled studs in a row.`);
    } else if (notes.length === 0) {
      notes.push(`Bore is ${(ratio * 100).toFixed(0)}% of the ${width}" depth.`);
    }
  } else if (member.kind === "plate") {
    const width = member.depthIn;
    if (diameter > width + 1e-6) {
      fail(`Hole ${diameter.toFixed(2)}" is wider than the ${width}" plate. The plate has to be cut out, not just bored.`);
    } else if (diameter > width * 0.5) {
      warn(`Hole is ${((diameter / width) * 100).toFixed(0)}% of the plate width. A top plate cut past half its width needs a metal tie (or sheathing covering that face).`);
    } else if (notes.length === 0) {
      notes.push("Plate bore is within half the plate width.");
    }
  }
  m.status = status;
  m.notes = notes;
  return m;
}

function metrics(
  member: Member,
  center: Vec3,
  r: number,
  project: Project,
  status: HoleStatus,
  notes: string[],
) {
  const top = member.box.max.y;
  const bottom = member.box.min.y;
  const midY = (top + bottom) / 2;
  const along = project.wall.along;
  const longAxis: "x" | "y" | "z" =
    member.kind === "joist" ? (project.floor.runAxis) : along;
  const edgeAxis: "x" | "z" = member.kind === "joist" ? perpAxis(project.floor.runAxis) : perpAxis(along);
  const edgeNearIn = center[edgeAxis] - r - member.box.min[edgeAxis];
  const edgeFarIn = member.box.max[edgeAxis] - (center[edgeAxis] + r);
  const depthMid = (member.box.min[edgeAxis] + member.box.max[edgeAxis]) / 2;
  const offsetFromMidDepthIn = member.kind === "joist" || member.kind === "subfloor" ? center.y - midY : center[edgeAxis] - depthMid;
  return {
    status,
    notes,
    offsetFromMidDepthIn,
    edgeTopIn: top - (center.y + r),
    edgeBottomIn: center.y - r - bottom,
    edgeNearIn,
    edgeFarIn,
    alongIn: center[longAxis] - member.box.min[longAxis],
  };
}

export function findHoles(project: Project, members: Member[], segments: Segment[]): Hole[] {
  const holes: Hole[] = [];
  for (const segment of segments) {
    for (const member of members) {
      const hit = segmentBox(segment.a, segment.b, member.box);
      if (!hit) continue;
      const diameter = holeDiameter(segment.size, project.holeClearanceIn);
      const judged = assessHole(project, member, hit.mid, diameter);
      holes.push({
        id: `${segment.id}:${member.id}`,
        runId: segment.runId,
        segmentId: segment.id,
        memberId: member.id,
        memberLabel: member.label,
        memberKind: member.kind,
        service: segment.service,
        size: segment.size,
        center: hit.mid,
        diameterIn: diameter,
        offsetFromMidDepthIn: judged.offsetFromMidDepthIn,
        edgeTopIn: judged.edgeTopIn,
        edgeBottomIn: judged.edgeBottomIn,
        edgeNearIn: judged.edgeNearIn,
        edgeFarIn: judged.edgeFarIn,
        alongIn: judged.alongIn,
        status: judged.status,
        notes: judged.notes,
      });
    }
  }
  flagCloseHoles(holes);
  return holes;
}

/** IRC R502.8.1: holes in a joist stay at least 2" apart, edge to edge. */
function flagCloseHoles(holes: Hole[]): void {
  const byMember = new Map<string, Hole[]>();
  for (const hole of holes) {
    if (hole.memberKind !== "joist") continue;
    const list = byMember.get(hole.memberId) ?? [];
    list.push(hole);
    byMember.set(hole.memberId, list);
  }
  for (const list of byMember.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const gap = dist(list[i].center, list[j].center) - list[i].diameterIn / 2 - list[j].diameterIn / 2;
        if (gap < 2 - 1e-6) {
          const text = `This hole is ${gap.toFixed(2)}" from another hole in the same joist. Keep at least 2" of wood between holes.`;
          for (const hole of [list[i], list[j]]) {
            hole.status = "fail";
            if (!hole.notes.includes(text)) hole.notes.push(text);
          }
        }
      }
    }
  }
}

export function findCrossings(project: Project, built: BuiltRun[]): Crossing[] {
  const crossings: Crossing[] = [];
  const segments = built.flatMap((run) => run.segments);
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i];
      const b = segments[j];
      if (a.runId === b.runId) continue;
      if (sharesEnd(a, b) || endpointLiesOn(a, b) || endpointLiesOn(b, a)) continue;
      const prox = segmentProximity(a.a, a.b, b.a, b.b);
      const ra = PIPE_OD[a.size] / 2;
      const rb = PIPE_OD[b.size] / 2;
      const surface = prox.gap - ra - rb;
      if (surface > 2.5 && !prox.parallel) continue;
      if (prox.parallel && surface > 2.5) continue;
      // Ignore pairs that merely pass far apart along a parallel run.
      if (surface > project.pipeClearanceIn + 1 && prox.gap > ra + rb + 2) continue;
      const upper = prox.pointA.y >= prox.pointB.y ? a : b;
      let status: Crossing["status"] = "pass";
      let note = `Outsides clear by ${surface.toFixed(2)}".`;
      if (surface < -0.05) {
        status = "fail";
        note = `Pipes overlap by ${(-surface).toFixed(2)}".`;
      } else if (surface < project.pipeClearanceIn - 1e-6) {
        status = "warn";
        note = `${surface.toFixed(2)}" between the outsides. The layout allowance is ${project.pipeClearanceIn}".`;
      } else if (surface < 0.5) {
        status = "warn";
        note = `${surface.toFixed(2)}" between the outsides. It clears the ${project.pipeClearanceIn}" allowance with little left.`;
      }
      crossings.push({
        id: `${a.id}:${b.id}`,
        aRunId: a.runId,
        bRunId: b.runId,
        aService: a.service,
        bService: b.service,
        point: prox.point,
        centerGapIn: prox.gap,
        surfaceClearanceIn: surface,
        upperRunId: upper.runId,
        status,
        note,
      });
    }
  }
  return dedupeCrossings(crossings);
}

function sharesEnd(a: Segment, b: Segment): boolean {
  return dist(a.a, b.a) < 0.4 || dist(a.a, b.b) < 0.4 || dist(a.b, b.a) < 0.4 || dist(a.b, b.b) < 0.4;
}

/** A branch that starts or ends inside another pipe is a joint, not a crossing. */
function endpointLiesOn(segment: Segment, other: Segment): boolean {
  const allowance = PIPE_OD[other.size] / 2 + 0.4;
  return [segment.a, segment.b].some((end) => segmentProximity(other.a, other.b, end, end).gap < allowance);
}

function dedupeCrossings(items: Crossing[]): Crossing[] {
  const kept: Crossing[] = [];
  for (const item of items) {
    const prior = kept.find(
      (other) =>
        ((other.aRunId === item.aRunId && other.bRunId === item.bRunId) ||
          (other.aRunId === item.bRunId && other.bRunId === item.aRunId)) &&
        dist(other.point, item.point) < 1.5,
    );
    if (!prior) kept.push(item);
    else if (item.surfaceClearanceIn < prior.surfaceClearanceIn) {
      const index = kept.indexOf(prior);
      kept[index] = item;
    }
  }
  return kept;
}

export function slopeBudgets(project: Project, built: BuiltRun[], holes: Hole[], crossings: Crossing[]): SlopeBudget[] {
  return built
    .filter((run) => run.spec.service === "drain" && run.spec.id !== "stack")
    .map((run) => budgetFor(project, run, holes, crossings))
    .filter((budget) => budget.lengthIn > 0);
}

function budgetFor(project: Project, run: BuiltRun, holes: Hole[], crossings: Crossing[]): SlopeBudget {
  const path = drainPath(run.spec.points, project.slopeInPerFt);
  const horiz: { a: Vec3; b: Vec3 }[] = [];
  let plan = 0;
  let drop = 0;
  let leastSlope = Infinity;
  for (let i = 1; i < run.spec.points.length; i++) {
    const a = run.spec.points[i - 1];
    const b = run.spec.points[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length === 0) continue;
    horiz.push({ a, b });
    plan += length;
    drop += a.y - b.y;
    leastSlope = Math.min(leastSlope, (a.y - b.y) * 12 / length);
  }
  const required = (plan / 12) * routingSlope(project.slopeInPerFt);
  const radius = PIPE_OD[run.spec.size] / 2;
  const depth = joistDepth(project.floor);
  const joistTop = project.floor.topIn;
  const joistBottom = joistTop - depth;
  const runHoles = holes.filter((hole) => hole.runId === run.spec.id && hole.memberKind === "joist");
  let high = joistTop - project.pipeClearanceIn - radius;
  let low = joistBottom + radius + project.pipeClearanceIn;
  let limitedBy = "joist bay, from the underside of the subfloor to the bottom of the joist";
  if (runHoles.length > 0) {
    const holeR = runHoles[0].diameterIn / 2;
    const windowHigh = joistTop - 2 - holeR;
    const windowLow = joistBottom + 2 + holeR;
    high = Math.min(high, windowHigh);
    low = Math.max(low, windowLow);
    limitedBy = "Solid-sawn bore window (2\" off the top and bottom, hole included)";
  }
  const above = crossings.filter(
    (crossing) =>
      (crossing.aRunId === run.spec.id || crossing.bRunId === run.spec.id) &&
      crossing.upperRunId !== run.spec.id,
  );
  const tightCrossing = above.reduce<Crossing | null>(
    (best, crossing) => (!best || crossing.surfaceClearanceIn < best.surfaceClearanceIn ? crossing : best),
    null,
  );
  if (tightCrossing && tightCrossing.surfaceClearanceIn < 0.5) {
    const otherId = tightCrossing.aRunId === run.spec.id ? tightCrossing.bRunId : tightCrossing.aRunId;
    const clearance = tightCrossing.surfaceClearanceIn.toFixed(2);
    limitedBy =
      tightCrossing.surfaceClearanceIn < 0
        ? `${limitedBy}. ${otherId} conflicts with this drain (${clearance}").`
        : `${limitedBy}. ${otherId} passes ${clearance}" outside this drain.`;
  }
  let margin = high - low - required;
  if (runHoles.length === 0) {
    const lowEnd = horiz[horiz.length - 1]?.b.y ?? low;
    if (lowEnd < joistBottom) {
      limitedBy = "Already below the joists, so the bore window does not pinch this fall.";
      margin = drop - required;
    }
  }
  const roomAbove = high - (horiz[0]?.a.y ?? high);
  const roomBelow = (horiz[horiz.length - 1]?.b.y ?? low) - low;
  let status: SlopeBudget["status"] = "pass";
  const pinched = runHoles.length > 0 && margin < 0.5;
  if (!path.ok || (runHoles.length > 0 && margin < -0.05)) status = "fail";
  else if (pinched || (tightCrossing && tightCrossing.surfaceClearanceIn < 0.5)) status = "warn";
  return {
    runId: run.spec.id,
    name: run.spec.name,
    service: run.spec.service,
    lengthIn: plan,
    slopeInPerFt: plan > 0 ? leastSlope : 0,
    gradeStop: path.ok ? undefined : path,
    requiredFallIn: required,
    actualFallIn: drop,
    slopeSurplusIn: drop - required,
    marginIn: margin,
    highCenterIn: high,
    lowCenterIn: low,
    roomAboveIn: roomAbove,
    roomBelowIn: roomBelow,
    limitedBy,
    status,
  };
}

export function hardFailCount(holes: Hole[], fittings: FittingUse[], service: RunSpec["service"]): number {
  let n = holes.filter((hole) => hole.status === "fail").length;
  if (service === "drain") {
    for (const fitting of fittings) {
      if (fittingVerdictShape(fitting) === "fail") n += 1;
    }
  }
  return n;
}

/** Shape-only check used while ranking candidates. The full paraphrase lives in the rules. */
export function fittingVerdictShape(fitting: FittingUse): "pass" | "warn" | "fail" {
  if (fitting.role === "flange" || fitting.role === "closet-bend") return "pass";
  if (fitting.catalogId === "san-tee" || fitting.catalogId === "san-tee-reducing") {
    return fitting.dirClass === "H-V" ? "pass" : "fail";
  }
  if (fitting.catalogId === "quarter-bend" && fitting.dirClass === "H-H") return "fail";
  if (fitting.catalogId === "vent-ell") return "fail";
  if (fitting.catalogId === "long-sweep" && fitting.dirClass === "V-H") return "warn";
  if (fitting.catalogId === "quarter-bend") return "warn";
  return "pass";
}

export function scoreRoute(holes: number, fittings: number, lengthIn: number, hardFails: number): RouteScore {
  return { holes, fittings, lengthIn, score: scoreValue(holes, fittings, lengthIn), hardFails };
}

function countJoistAndStudHoles(holes: Hole[]): number {
  return holes.filter((hole) => hole.memberKind === "joist" || hole.memberKind === "stud" || hole.memberKind === "plate" || hole.memberKind === "blocking").length;
}

export function evaluatePolyline(project: Project, spec: RunSpec, members: Member[]): RouteScore {
  const built = buildOne(project, spec);
  const holes = findHoles(project, members, built.segments);
  const fails = hardFailCount(holes, built.fittings, spec.service);
  const score = scoreRoute(countJoistAndStudHoles(holes), built.fittings.length, built.lengthIn, fails);
  if (spec.search) {
    const target = spec.search.target ?? stackAt(project, spec.search.joinY);
    score.fitStop = checkRouteFit(spec, project.material, target, built.fittings.filter(f => f.role === "elbow"));
    if (score.fitStop) score.hardFails++;
    if (spec.service === "vent" && spec.points.some((p,i) => i && p.y < spec.points[i-1].y))
      score.caution = "Check vent use and drainage of the descending leg";
  }
  if (spec.service === "drain") {
    const path = drainPath(spec.points, project.slopeInPerFt);
    if (!path.ok) {
      if (conditionalDrainPath(spec.points, project.slopeInPerFt, spec.size, project.profile)?.ok) {
        score.caution = `4″ at ≥⅛″/ft. Verify ¼″/ft is impractical and obtain local approval. Section ${path.section} misses target by ${path.shortfallIn.toFixed(3)}″.`;
      } else {
        score.gradeStop = path;
        score.hardFails++;
      }
    }
  }
  return score;
}

export function buildCandidates(project: Project, spec: RunSpec, members: Member[]): RouteOption[] {
  if (!spec.search) return [];
  const polylines = generatedPolylines(project, spec);
  const options: RouteOption[] = polylines.map((item) => ({
    id: `${spec.id}:${item.id}`,
    label: item.label,
    manual: item.id === "manual",
    points: item.points,
    score: evaluatePolyline(project, { ...spec, points: item.points }, members),
    recommended: false,
    bestScore: false,
  }));
  const ranked = options
    .filter((option) => !option.score.hardFails && !option.score.caution)
    .sort(compareOptions);
  if (ranked[0]) ranked[0].recommended = true;
  const fewest = [...ranked].sort((a, b) => a.score.score - b.score.score);
  if (fewest[0]) fewest[0].bestScore = true;
  return options;
}

function compareOptions(a: RouteOption, b: RouteOption): number {
  if (a.score.hardFails !== b.score.hardFails) return a.score.hardFails - b.score.hardFails;
  if (a.score.score !== b.score.score) return a.score.score - b.score.score;
  return a.label.localeCompare(b.label);
}

function generatedPolylines(project: Project, spec: RunSpec): { id: string; label: string; points: Vec3[] }[] {
  const search = spec.search;
  if (!search) return [];
  const from = search.from;
  const along = project.wall.along;
  const join = search.target ? { ...search.target } : stackAt(project, search.joinY);
  const wallY = from.y;
  const inWallHorizontal = { ...from };
  inWallHorizontal[along] = join[along];
  inWallHorizontal.y = wallY;
  const inWallEnd = { ...join };
  const bayDrop = { ...from, y: search.joinY };
  const joistRun = project.floor.runAxis;
  const parallel = { ...bayDrop };
  parallel[joistRun] = join[joistRun];
  const zig = { ...parallel };
  const spacingAxis = perpAxis(joistRun);
  zig[spacingAxis] = join[spacingAxis] + project.floor.spacingIn * 2;
  const items = [
    { id: "manual", label: "Manual route", points: spec.points },
    {
      id: "in-wall",
      label: search.mode === "vent-to-stack" ? "Up the wall, above the flood rim" : "Through the studs",
      points: ventOrDrainWall(project, spec, from, join, inWallHorizontal, inWallEnd),
    },
    {
      id: "under-joists",
      label: "Under the joists, then across",
      points: [from, bayDrop, parallel, join],
    },
    {
      id: "zigzag",
      label: "Detour across extra bays",
      points: [from, bayDrop, parallel, zig, join],
    },
  ];
  const placed = items.flatMap((item) => {
    if (item.id === "manual") return [item];
    if (spec.service !== "drain") return [{ ...item, points: dedupe(item.points) }];
    const normal = drainPath(item.points, project.slopeInPerFt, true);
    const path = normal.ok ? normal :
      conditionalDrainPath(item.points, project.slopeInPerFt, spec.size, project.profile, true) ?? normal;
    if (!path.ok) return [];
    return [{ ...item, points: path.points.filter((p, i) => !i || dist(p, path.points[i - 1]) > 0) }];
  });
  // A small elevation change can be the difference between an empty and a viable range.
  const key = (points: Vec3[]) => points.map((p) => `${p.x},${p.y},${p.z}`).join("|");
  return placed.filter((item, index) => placed.findIndex((other) => key(other.points) === key(item.points)) === index);
}

function ventOrDrainWall(
  project: Project,
  spec: RunSpec,
  from: Vec3,
  join: Vec3,
  inWallHorizontal: Vec3,
  inWallEnd: Vec3,
): Vec3[] {
  if (spec.search?.mode !== "vent-to-stack") return [from, inWallHorizontal, inWallEnd];
  const rim = (spec.search.floodRimIn ?? 30) + 6;
  const up = { ...from, y: Math.max(from.y, rim) };
  const over = { ...up };
  const perp = perpAxis(project.wall.along);
  if (spec.search.target) {
    // When the directions call for a return, lift the crossing above both
    // terminals even if the assumed flood rim is below the work.
    if ((spec.search.fromAxis?.y ?? 0) > 0 && (spec.search.targetAxis?.y ?? 0) < 0) {
      const bend = sizeRow("quarter-bend", String(spec.size), project.material);
      if (bend?.centerToEnd) {
        const endRoom = bend.centerToEnd + hubDepth[spec.size];
        up.y = Math.max(up.y, Math.max(from.y, join.y) + endRoom);
      }
    }
    // Keep the true endpoint, even when the crossing is higher.
    return dedupe([from, up, { ...join, y: up.y }, join]);
  }
  over[project.wall.along] = join[project.wall.along];
  over[perp] = wallCenterPerp(project.wall);
  const into = stackAt(project, up.y);
  return dedupe([from, up, over, into]);
}

function dedupe(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const point of points) {
    const prev = out[out.length - 1];
    if (!prev || dist(prev, point) > 0.2) out.push(point);
  }
  return out;
}

export function comparisonsFor(project: Project, members: Member[]): RouteComparison[] {
  return project.runs
    .filter((run) => run.search)
    .map((run) => ({
      runId: run.id,
      name: run.name,
      service: run.service,
      options: buildCandidates(project, run, members),
    }));
}

function socketNominal(sizeKey: string, leg: "run" | "branch"): Nominal {
  const parts = sizeKey.split("x").map(Number);
  if (parts.length === 1) return parts[0] as Nominal;
  if (sizeKey === "3x4") return leg === "branch" ? 3 : 4;
  return (leg === "branch" ? parts[parts.length - 1] : parts[0]) as Nominal;
}

function eatInches(catalogId: string, sizeKey: string, material: Material, leg: "run" | "branch"): number {
  const row = sizeRow(catalogId, sizeKey, material) ?? sizeRow(catalogId, sizeKey.split("x")[0], material);
  if (!row) return 0;
  let center = 0;
  if (leg === "branch") center = row.branch ?? row.centerToEnd ?? 0;
  else center = row.run ?? row.runUp ?? row.centerToEnd ?? 0;
  if (!center) return 0;
  const nominal = socketNominal(sizeKey, leg);
  if (!(nominal in PIPE_OD)) return 0;
  return layingLength(center, nominal, material);
}

export function buildParts(project: Project, built: BuiltRun[]): PartsList {
  const lines: PartLine[] = [];
  const fitCount = new Map<string, { catalogId: string; sizeKey: string; qty: number }>();
  for (const run of built) {
    for (const fitting of run.fittings) {
      const key = `${fitting.catalogId}|${fitting.sizeLabel}`;
      const existing = fitCount.get(key);
      if (existing) existing.qty += 1;
      else fitCount.set(key, { catalogId: fitting.catalogId, sizeKey: fitting.sizeLabel, qty: 1 });
    }
    if (run.spec.service === "drain" && run.spec.id !== "stack" && !run.spec.id.startsWith("wc")) {
      const key = `p-trap|${run.spec.size}`;
      const existing = fitCount.get(key);
      if (existing) existing.qty += 1;
      else fitCount.set(key, { catalogId: "p-trap", sizeKey: String(run.spec.size), qty: 1 });
    }
  }
  for (const group of fitCount.values()) {
    const price = lookupPrice(group.catalogId, group.sizeKey);
    const note = price
      ? `${price.note} PVC reference only; ABS price was not confirmed. ${price.sourceName}, ${price.asOf}.`
      : "No price was confirmed for this fitting.";
    lines.push({
      key: `${group.catalogId}|${group.sizeKey}`,
      kind: "fitting",
      label: `${group.catalogId} ${group.sizeKey}`,
      qty: group.qty,
      unit: "ea",
      unitPrice: price ? price.usd : null,
      extended: price ? price.usd * group.qty : null,
      priceStatus: price ? "unverified" : "none",
      priceNote: note,
    });
  }
  const pipeFeet = new Map<Nominal, number>();
  for (const run of built) {
    for (const segment of run.segments) {
      const startFit = run.fittings.find((fit) => dist(fit.at, segment.a) < 0.4);
      const endFit = run.fittings.find((fit) => dist(fit.at, segment.b) < 0.4);
      const eatA = startFit ? eatInches(startFit.catalogId, startFit.sizeLabel, project.material, "run") : 0;
      const eatB = endFit
        ? eatInches(endFit.catalogId, endFit.sizeLabel, project.material, endFit.role === "branch" ? "branch" : "run")
        : 0;
      const cut = Math.max(0, dist(segment.a, segment.b) - eatA - eatB);
      pipeFeet.set(segment.size, (pipeFeet.get(segment.size) ?? 0) + cut / 12);
    }
  }
  let feet = 0;
  for (const [size, amount] of pipeFeet) {
    feet += amount;
    lines.push({
      key: `pipe|${size}`,
      kind: "pipe",
      label: `${size}" ${project.material} DWV pipe`,
      qty: Math.round(amount * 100) / 100,
      unit: "ft",
      unitPrice: null,
      extended: null,
      priceStatus: "none",
      priceNote: "Pipe stick price was not confirmed. Footage is cut length after socket make-up, not a stick nesting.",
    });
  }
  const referenceSubtotal = lines.reduce((sum, line) => sum + (line.extended ?? 0), 0);
  const unpricedLines = lines.filter((line) => line.unitPrice === null).length;
  return {
    lines,
    referenceSubtotal,
    unpricedLines,
    pipeFeet: feet,
    note:
      project.material === "ABS"
        ? "Subtotal uses unverified PVC shelf snippets as a reference. ABS prices were not confirmed and are not included as if they matched PVC."
        : "Subtotal uses unverified PVC shelf snippets. Unpriced lines are omitted from the sum.",
  };
}

export function activeRuns(project: Project): BuiltRun[] {
  return project.runs.map((spec) => buildOne(project, spec));
}

export function memberList(project: Project): Member[] {
  return buildMembers(project);
}

export function pointAlong(points: Vec3[], target: Vec3): number {
  let walked = 0;
  let best = 0;
  let bestGap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const span = dist(a, b);
    const steps = Math.max(2, Math.ceil(span));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const p = lerp(a, b, t);
      const gap = dist(p, target);
      if (gap < bestGap) {
        bestGap = gap;
        best = walked + span * t;
      }
    }
    walked += span;
  }
  return best;
}
