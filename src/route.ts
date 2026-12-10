import { catalogHubOutsideDiameter, holeDiameter, hubOutsideDiameter, layingLength, PIPE_OD, sizeRow, socketDepth } from "./data/fittings";
import { branchOutOf, catalogLegs, orientBranch, rollPhrase } from "./dwv/orient";
import { lookupPrice } from "./data/prices";
import { framingIssues, joistClearBand } from "./envelope";
import { buildMembers, joistCenters, joistDepth, joistThickness, perpAxis, stackAt, wallCenterPerp, wallThickness, wallTopIn } from "./framing";
import {
  add,
  angleDeg,
  boxCenter,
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
import { mergeBores } from "./openings";
import { subfloorTopIn } from "./units";
import type {
  Box,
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
  SlopeSegment,
  Vec3,
} from "./types";

export interface Chosen {
  catalogId: string;
  sizeKey: string;
  role: FittingUse["role"];
  note: string;
  kind: NonNullable<FittingUse["kind"]>;
  illegal?: boolean;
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
  barrelSize?: Nominal,
): Chosen {
  const stack = barrelSize ?? project.stack.size;
  const size = run.size;
  const reducing = size !== stack;
  const sizeKey = reducing ? `${stack}x${size}` : String(size);
  const allow16 = project.constraints ? project.constraints.allowSixteenthBends : true;
  const bucket = bendBucket(angle);
  if (!branch && bucket === 22.5 && !allow16) {
    return {
      catalogId: "sixteenth-bend",
      sizeKey: String(size),
      role: "elbow",
      kind: "sixteenth-bend",
      illegal: true,
      note: "No legal fitting: 22.5° fittings are turned off. This offset needs a 45° or a 90°.",
    };
  }
  if (branch) {
    if (dir === "H-V" && (angle <= 30 || angle >= 60)) {
      return {
        catalogId: reducing ? "san-tee-reducing" : "san-tee",
        sizeKey: reducing ? sizeKey : String(stack),
        role: "branch",
        kind: "sanitary-tee",
        note: "Horizontal branch into a vertical barrel. A sanitary tee is only for that turn.",
      };
    }
    if (angle > 30 && angle < 60) {
      return {
        catalogId: reducing ? "wye-reducing" : "wye",
        sizeKey: reducing ? `${stack}x${size}` : String(stack),
        role: "branch",
        kind: "wye",
        note: "Branch enters at 45° from above. The takeoff is a wye.",
      };
    }
    if (dir === "V-H" || dir === "H-H") {
      return {
        catalogId: reducing ? "wye-reducing" : "combo",
        sizeKey: reducing ? `${stack}x${size}` : String(stack),
        role: "branch",
        kind: dir === "H-H" ? "combo" : "wye",
        note:
          dir === "H-H"
            ? "Horizontal into horizontal uses a combo wye and 1/8 bend, not a sanitary tee."
            : "Vertical into horizontal uses a wye or a combo, not a sanitary tee.",
      };
    }
    return {
      catalogId: reducing ? "wye-reducing" : "wye",
      sizeKey: reducing ? `${stack}x${size}` : String(stack),
      role: "branch",
      kind: "wye",
      note: "Branch enters nearer 45°, so the takeoff is a wye.",
    };
  }
  if (run.service === "vent") {
    if (bucket === 90) {
      return {
        catalogId: "vent-ell",
        sizeKey: String(size),
        role: "elbow",
        kind: "vent-ell",
        note: "Vent 90. A short-pattern vent ell (Charlotte part 331). Drains do not use this fitting.",
      };
    }
    if (bucket === 45) {
      return { catalogId: "eighth-bend", sizeKey: String(size), role: "elbow", kind: "eighth-bend", note: "Vent 45. A 1/8 bend." };
    }
    return { catalogId: "sixteenth-bend", sizeKey: String(size), role: "elbow", kind: "sixteenth-bend", note: "Vent 22.5°. A 1/16 bend." };
  }
  if (bucket === 22.5) {
    return { catalogId: "sixteenth-bend", sizeKey: String(size), role: "elbow", kind: "sixteenth-bend", note: "Drainage 22.5°. A 1/16 bend." };
  }
  if (bucket === 45) {
    return { catalogId: "eighth-bend", sizeKey: String(size), role: "elbow", kind: "eighth-bend", note: "Drainage 45°. A 1/8 bend." };
  }
  if (dir === "V-H" && isWaterClosetRun(project, run)) {
    return {
      catalogId: "closet-bend",
      sizeKey: "3x4",
      role: "closet-bend",
      kind: "closet-bend",
      note: "Water closet turn from the flange down into the horizontal.",
    };
  }
  if (dir === "V-H") {
    return {
      catalogId: "long-sweep",
      sizeKey: String(size),
      role: "elbow",
      kind: "long-sweep",
      note: "Vertical turning to horizontal. A long-sweep 1/4 bend, not a short 90.",
    };
  }
  if (dir === "H-H") {
    // A turn near 90° can be a long-sweep quarter bend (UPC 706.4). A wider turn is still not that fitting.
    if (angle <= 112) {
      const sweep = sizeRow("long-sweep", String(size), project.material);
      if (sweep?.centerToEnd) {
        return {
          catalogId: "long-sweep",
          sizeKey: String(size),
          role: "elbow",
          kind: "long-sweep",
          note: `UPC 706.4 allows a long-sweep quarter bend for this horizontal turn. The ${size}" ${project.material.toUpperCase()} catalog center-to-end is ${sweep.centerToEnd}".`,
        };
      }
    }
    return {
      catalogId: "quarter-bend",
      sizeKey: String(size),
      role: "elbow",
      kind: "quarter-bend",
      illegal: true,
      note: "No legal fitting: a single 90° on a horizontal drain is not allowed. Use a wye, a combo, a long-sweep quarter bend, or two 45° bends.",
    };
  }
  const sweep = sizeRow("quarter-bend", String(size), project.material);
  return {
    catalogId: "quarter-bend",
    sizeKey: String(size),
    role: "elbow",
    kind: "quarter-bend",
    note: sweep?.centerToEnd
      ? `Horizontal turning down to vertical. A medium-radius short sweep (Charlotte part 300), center-to-end ${sweep.centerToEnd}". A vent ell is not used on a drain, and this fitting is not laid flat.`
      : "Horizontal turning down to vertical. A medium-radius short sweep, not a vent 90.",
  };
}

function isWaterClosetRun(project: Project, run: RunSpec): boolean {
  if (run.id.startsWith("wc")) return true;
  return project.fixtures.some((fixture) => fixture.kind === "water-closet" && fixture.drainRunId === run.id);
}

/** Inches of clear bay from a pipe center to the next joist face, in the direction of travel. */
function clearBayAhead(project: Project, at: Vec3, direction: Vec3, size: Nominal): number {
  const axis = perpAxis(project.floor.runAxis);
  const travel = direction[axis];
  if (Math.abs(travel) < 0.2) return 99;
  const sign = Math.sign(travel);
  const radius = PIPE_OD[size] / 2;
  const half = joistThickness(project.floor) / 2;
  let room = 99;
  for (const center of joistCenters(project.floor)) {
    const face = center - sign * half;
    const reach = sign * (face - at[axis]) - radius;
    if (reach > 0.2 && reach < room) room = reach;
  }
  return room;
}

export function buildOne(project: Project, spec: RunSpec): BuiltRun {
  const segments: Segment[] = [];
  const fittings: FittingUse[] = [];
  for (let i = 1; i < spec.points.length; i++) {
    const a = spec.points[i - 1];
    const b = spec.points[i];
    if (dist(a, b) < 0.2) continue;
    let end = b;
    if (i === spec.points.length - 1 && spec.id !== "stack" && onStack(project, b)) {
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
    if (angle < 11) continue;
    // The last leg is the branch roll. A 22.5° roll is that fitting's elevation, not a sixteenth bend in the run.
    const rise = (Math.atan2(-outgoing.y, Math.hypot(outgoing.x, outgoing.z)) * 180) / Math.PI;
    if (spec.service === "drain" && i === spec.points.length - 2 && rise >= 22 && rise < 60 && angle < 34) continue;
    const ventTakeoff = project.runs.find((run) => {
      if (run.service !== "vent" || run.points.length < 2) return false;
      if (dist(run.points[0], spec.points[i]) > 0.6) return false;
      return Math.abs(run.points[1].x - run.points[0].x) < 0.45 && Math.abs(run.points[1].z - run.points[0].z) < 0.45 && run.points[1].y > run.points[0].y + 0.4;
    });
    let chosen = chooseFitting(project, spec, dir, angle, Boolean(ventTakeoff) && dir === "H-V");
    if (chosen.catalogId === "vent-ell") {
      const sharing = project.fixtures.filter((fixture) => fixture.ventRunId === spec.id);
      const rim = (sharing.length ? Math.max(...sharing.map((fixture) => fixture.floodRimIn)) : 0) + 6;
      if (spec.points[i].y < rim - 0.1) {
        chosen = {
          catalogId: "quarter-bend",
          sizeKey: chosen.sizeKey,
          role: "elbow",
          kind: "quarter-bend",
          note: "This vent turns before it is 6\" above the flood rim, so the elbow is a drainage quarter bend rather than a short vent ell.",
        };
      }
    }
    if (chosen.catalogId === "long-sweep" && dir === "H-H") {
      const need = sizeRow("long-sweep", String(spec.size), project.material)?.centerToEnd ?? 0;
      const incomingLeg = len(incoming);
      const outgoingLeg = len(outgoing);
      if (need > 0 && (incomingLeg + 0.05 < need || outgoingLeg + 0.05 < need)) {
        chosen = {
          ...chosen,
          illegal: true,
          note: `The ${spec.size}" long-sweep needs ${need}" of centerline on each leg. This turn has ${incomingLeg.toFixed(1)}" incoming and ${outgoingLeg.toFixed(1)}" outgoing.`,
        };
      }
    }
    if (chosen.illegal && chosen.catalogId === "quarter-bend" && dir === "H-H" && angle > 112) {
      const sweep = sizeRow("long-sweep", String(spec.size), project.material)?.centerToEnd;
      const eighth = sizeRow("eighth-bend", String(spec.size), project.material)?.centerToEnd;
      const room = clearBayAhead(project, spec.points[i], outgoing, spec.size);
      if (sweep && eighth && room < sweep + 0.05) {
        chosen = {
          ...chosen,
          note: `This horizontal turn is ${Math.round(angle)}°. A ${spec.size}" long-sweep needs ${sweep}" of centerline on the outgoing leg and the eighth bend needs ${eighth}". The clear joist bay that way is ${room.toFixed(1)}". The leg would enter the next joist, and the 45° that follows would bore that same joist again, closer than the 2" IRC R502.8.1 spacing.`,
        };
      }
    }
    const made = {
      id: `${spec.id}-f${i}`,
      catalogId: chosen.catalogId,
      runId: spec.id,
      sizeLabel: chosen.sizeKey,
      at: spec.points[i],
      dirClass: dir,
      angleDeg: angle,
      role: chosen.role,
      note: chosen.note,
      kind: chosen.kind,
      illegal: chosen.illegal,
    };
    const ventRise = ventTakeoff ? sub(ventTakeoff.points[1], ventTakeoff.points[0]) : undefined;
    fittings.push(ventRise ? withRoll(project, made, outgoing, mul(norm(ventRise), -1), "vent") : made);
  }
  const last = spec.points[spec.points.length - 1];
  const prev = spec.points[spec.points.length - 2];
  const main = project.runs.find((run) => run.id === "main-drain");
  const air = project.runs.find((run) => run.id === "air-stack");
  const onMain = Boolean(main && last && nearPolyline(main.points, last));
  const onAir = Boolean(air && last && nearPolyline(air.points, last));
  if (last && prev && (onStack(project, last) || onMain || onAir) && spec.id !== "stack" && spec.id !== "main-drain" && spec.id !== "air-stack" && spec.search) {
    const approach = sub(last, prev);
    const intoMain = Boolean(onMain && main && !onStack(project, last));
    const barrel = intoMain && main ? barrelDirection(main.points, last) : { x: 0, y: -1, z: 0 };
    const barrelSize = intoMain && main ? main.size : project.stack.size;
    const dir = dirClass(approach, barrel);
    const fromHoriz = (Math.asin(Math.min(1, Math.abs(approach.y) / Math.max(len(approach), 1e-6))) * 180) / Math.PI;
    const chosen = chooseFitting(project, spec, dir, fromHoriz, true, barrelSize);
    fittings.push(
      withRoll(
        project,
        {
          id: `${spec.id}-branch`,
          catalogId: chosen.catalogId,
          runId: spec.id,
          sizeLabel: chosen.sizeKey,
          at: last,
          dirClass: dir,
          angleDeg: fromHoriz,
          role: "branch",
          note: chosen.note,
          kind: chosen.kind,
          illegal: chosen.illegal,
        },
        barrel,
        approach,
        spec.service === "vent" ? "vent" : "drain",
      ),
    );
    if (spec.size !== barrelSize) {
      fittings.push({
        id: `${spec.id}-reducer`,
        catalogId: "bushing",
        runId: spec.id,
        sizeLabel: `${barrelSize}x${spec.size}`,
        at: last,
        dirClass: dir,
        angleDeg: 0,
        role: "branch",
        kind: "reducer",
        note: `Reducer, ${barrelSize}" to ${spec.size}".`,
      });
    }
  }
  const host =
    last && spec.service === "drain" && !onStack(project, last) && !onMain
      ? project.runs.find(
          (run) =>
            run.id !== spec.id &&
            run.id !== "main-drain" &&
            run.service === "drain" &&
            run.points.length > 1 &&
            nearPolyline(run.points, last),
        )
      : undefined;
  if (host && last && prev && spec.search) {
    const approach = sub(last, prev);
    const barrel = barrelDirection(host.points, last);
    const dir = dirClass(approach, barrel);
    const fromHoriz = (Math.asin(Math.min(1, Math.abs(approach.y) / Math.max(len(approach), 1e-6))) * 180) / Math.PI;
    const chosen = chooseFitting(project, spec, dir, fromHoriz, true, host.size);
    fittings.push(
      withRoll(
        project,
        {
          id: `${spec.id}-host`,
          catalogId: chosen.catalogId,
          runId: spec.id,
          sizeLabel: chosen.sizeKey,
          at: last,
          dirClass: dir,
          angleDeg: fromHoriz,
          role: "branch",
          note: chosen.note,
          kind: chosen.kind,
          illegal: chosen.illegal,
        },
        barrel,
        approach,
        "drain",
      ),
    );
    if (spec.size !== host.size) {
      fittings.push({
        id: `${spec.id}-host-reducer`,
        catalogId: "bushing",
        runId: spec.id,
        sizeLabel: `${host.size}x${spec.size}`,
        at: last,
        dirClass: dir,
        angleDeg: 0,
        role: "branch",
        kind: "reducer",
        note: `Reducer, ${host.size}" to ${spec.size}".`,
      });
    }
  }
  placeCleanouts(project, spec, fittings);
  noteExistingHoles(project, spec, segments, fittings);
  if (isWaterClosetRun(project, spec)) {
    fittings.push({
      id: `${spec.id}-flange`,
      catalogId: "closet-flange",
      runId: spec.id,
      sizeLabel: project.catalogFittings === true ? "4x4" : "4x3",
      at: spec.points[0],
      dirClass: "V-V",
      angleDeg: 0,
      role: "flange",
      kind: "closet-flange",
      note:
        project.catalogFittings === true
          ? "Charlotte ABS 812 4×4 spigot flange, bottomed in the 4\" hub of closet bend 330."
          : "Closet flange at the floor.",
    });
  } else if (spec.service === "drain" && spec.id !== "stack" && spec.id !== "main-drain" && !spec.omitTrap) {
    fittings.push({
      id: `${spec.id}-trap`,
      catalogId: "p-trap",
      runId: spec.id,
      sizeLabel: String(spec.size),
      at: trapBottom(spec.points) ?? catalogTrapAt(project, spec) ?? spec.points[0],
      dirClass: "V-V",
      angleDeg: 0,
      role: "trap",
      kind: "p-trap",
      note: "P-trap.",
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

function noteExistingHoles(project: Project, spec: RunSpec, segments: Segment[], fittings: FittingUse[]): void {
  for (const hole of project.existingHoles ?? []) {
    const used = segments.some((segment) => segmentProximity(segment.a, segment.b, hole.center, hole.center).gap < hole.diameterIn / 2 + 0.4);
    if (!used) continue;
    fittings.push({
      id: `${spec.id}-existing-${hole.id}`,
      catalogId: "existing-hole",
      runId: spec.id,
      sizeLabel: hole.diameterIn.toFixed(2),
      at: hole.center,
      dirClass: "H-H",
      angleDeg: 0,
      role: "branch",
      kind: "existing-hole",
      note: `Existing ${hole.diameterIn.toFixed(2)}" hole in the ${hole.member.replace("-", " ")}.`,
    });
  }
}

/** UPC 707.4: upper end of a horizontal drain, and each aggregate turn past 135°. */
function placeCleanouts(project: Project, spec: RunSpec, fittings: FittingUse[]): void {
  if (spec.service !== "drain" || spec.points.length < 2 || spec.cleanout === "none") return;
  if (spec.cleanout === "user") {
    for (const at of spec.cleanoutAt ?? []) {
      fittings.push({
        id: `${spec.id}-cleanout-user-${fittings.length}`,
        catalogId: "cleanout",
        runId: spec.id,
        sizeLabel: String(spec.size),
        at,
        dirClass: "H-H",
        angleDeg: 0,
        role: "cleanout",
        kind: "cleanout",
        note: `Placed on ${spec.name} where you asked.`,
      });
    }
    return;
  }
  const placed: Vec3[] = [];
  const add = (at: Vec3, note: string) => {
    if (placed.some((point) => dist(point, at) < 8)) return;
    if (fittings.some((fitting) => fitting.kind === "cleanout" && dist(fitting.at, at) < 8)) return;
    placed.push(at);
    fittings.push({
      id: `${spec.id}-cleanout-${placed.length}`,
      catalogId: "cleanout",
      runId: spec.id,
      sizeLabel: String(spec.size),
      at,
      dirClass: "H-H",
      angleDeg: 0,
      role: "cleanout",
      kind: "cleanout",
      note,
    });
  };
  for (const at of spec.cleanoutAt ?? []) {
    add(at, "Cleanout tee with a plug, turned toward the room so it stays accessible in the wall (UPC 707.4).");
  }
  const end = spec.points[spec.points.length - 1];
  const start = spec.points[0];
  const drop = Math.abs(end.y - start.y);
  const plan = Math.hypot(end.x - start.x, end.z - start.z);
  if (spec.id === "main-drain" && plan > drop) {
    add(start, "Cleanout at the upper end of the horizontal drain (UPC 707.4).");
  }
  let turned = 0;
  for (let i = 1; i < spec.points.length - 1; i++) {
    const incoming = sub(spec.points[i], spec.points[i - 1]);
    const outgoing = sub(spec.points[i + 1], spec.points[i]);
    if (len(incoming) < 0.2 || len(outgoing) < 0.2) continue;
    const deflection = angleDeg(incoming, outgoing);
    if (deflection < 11) continue;
    turned += deflection;
    if (turned > 135.5) {
      add(spec.points[i], "Cleanout at an aggregate change of direction past 135° (UPC 707.4).");
      turned = 0;
    }
  }
  void project;
}

function nearPolyline(points: Vec3[], point: Vec3): boolean {
  for (let i = 1; i < points.length; i++) {
    if (segmentProximity(points[i - 1], points[i], point, point).gap < 1.5) return true;
  }
  return false;
}

function withRoll(project: Project, fitting: FittingUse, hostAxis: Vec3, approach: Vec3, takeoff: "drain" | "vent"): FittingUse {
  if (fitting.kind !== "wye" && fitting.kind !== "combo" && fitting.kind !== "sanitary-tee") return fitting;
  const roll = orientBranch(hostAxis, branchOutOf(approach), catalogLegs(fitting.catalogId, fitting.sizeLabel, project.material), takeoff);
  if (!roll) return fitting;
  const limit = takeoff === "drain" && roll.rollDeg < 45 ? project.runs.find((run) => run.id === fitting.runId)?.entryLimit : undefined;
  if (limit) roll.limit = limit;
  return { ...fitting, roll, note: `${fitting.note} ${rollPhrase(roll)}${limit ? ` ${limit}` : ""}` };
}

function barrelDirection(points: Vec3[], at: Vec3): Vec3 {
  let best = sub(points[points.length - 1], points[0]);
  let gap = Infinity;
  const hits: { dir: Vec3; starts: boolean }[] = [];
  for (let i = 1; i < points.length; i++) {
    const prox = segmentProximity(points[i - 1], points[i], at, at);
    const dir = sub(points[i], points[i - 1]);
    if (prox.gap < gap - 0.05) {
      gap = prox.gap;
      best = dir;
      hits.length = 0;
      hits.push({ dir, starts: dist(points[i - 1], at) < 0.6 });
    } else if (prox.gap <= gap + 0.05) {
      hits.push({ dir, starts: dist(points[i - 1], at) < 0.6 });
    }
  }
  // A wye that sits on a corner rolls about the barrel that leaves the joint, not the leg that arrives.
  return hits.find((hit) => hit.starts)?.dir ?? best;
}

/** Center of a catalog P-trap's U. The generic dip test misses it, because the rise back to the outlet is under 1.2". */
function catalogTrapAt(project: Project, spec: RunSpec): Vec3 | null {
  if (project.catalogFittings !== true) return null;
  const fixture = project.fixtures.find((item) => item.drainRunId === spec.id);
  if (fixture?.kind !== "bathtub" && fixture?.kind !== "shower") return null;
  const trap = sizeRow("p-trap", String(spec.size), project.material);
  const reach = (trap?.letters?.inletToOutletFace ?? 6) + 0.75;
  const origin = spec.points[0];
  const near = spec.points.filter((point) => Math.hypot(point.x - origin.x, point.z - origin.z) <= reach);
  if (!near.length) return null;
  const low = Math.min(...near.map((point) => point.y));
  const bottoms = near.filter((point) => point.y <= low + 0.05);
  const first = bottoms[0];
  const last = bottoms[bottoms.length - 1];
  return { x: (first.x + last.x) / 2, y: low, z: (first.z + last.z) / 2 };
}

function trapBottom(points: Vec3[]): Vec3 | null {
  let best: Vec3 | null = null;
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].y < points[i - 1].y - 1.2 && points[i].y < points[i + 1].y - 1.2) {
      if (!best || points[i].y < best.y) best = points[i];
    }
  }
  if (best) return best;
  // A standpipe P-trap is a flat U above the floor. An underfloor dip stays on the old test so a joist bore is not resized to the hub.
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].y < 1) continue;
    if (points[i].y >= points[i - 1].y - 1.1) continue;
    let j = i;
    while (j + 1 < points.length && Math.abs(points[j + 1].y - points[i].y) < 0.25) j++;
    if (j + 1 >= points.length || points[j + 1].y < points[j].y + 1.1) continue;
    const a = points[i];
    const b = points[j];
    return { x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 };
  }
  return null;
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
  horizontalBore = false,
): { status: HoleStatus; notes: string[]; offsetFromMidDepthIn: number; edgeTopIn: number; edgeBottomIn: number; edgeNearIn: number; edgeFarIn: number; alongIn: number } {
  const r = diameter / 2;
  const notes: string[] = [];
  let status: HoleStatus = "pass";
  const fail = (text: string) => {
    status = "fail";
    notes.push(text);
  };
  const deviate = (text: string) => {
    if (status !== "fail") status = "deviation";
    notes.push(text);
  };
  const warn = (text: string) => {
    if (status !== "fail" && status !== "deviation") status = "warn";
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
    const edge = Math.min(m.edgeTopIn, m.edgeBottomIn);
    const side = m.edgeTopIn < m.edgeBottomIn ? "top" : "bottom";
    if (diameter > maxDia + 1e-6) {
      fail(`Hole ${diameter.toFixed(2)}" is larger than one-third of the ${member.depthIn}" depth (${maxDia.toFixed(2)}").`);
    } else if (edge < 2 - 1e-6) {
      deviate(
        `Hole edge is ${edge.toFixed(2)}" from the ${side}, ${(2 - edge).toFixed(2)}" inside the 2" limit (IRC R502.8.1). The hole is still within one-third of the depth.`,
      );
    } else if (edge < 2.5) {
      warn(`Only ${edge.toFixed(2)}" of wood left to the nearer edge. The 2" limit is close.`);
    }
    if (status === "pass" && notes.length === 0) notes.push("Within the solid-sawn bore window.");
  } else if (member.kind === "stud" || member.kind === "blocking") {
    const width = member.depthIn;
    const ratio = diameter / width;
    const edge = Math.min(m.edgeNearIn, m.edgeFarIn);
    if (diameter > width + 0.05 || edge < -0.05) {
      fail(`Hole ${diameter.toFixed(2)}" does not fit in the ${width}" ${member.kind}.`);
    } else if (ratio > 0.6 + 1e-6) {
      deviate(
        `Hole is ${(ratio * 100).toFixed(0)}% of the ${width}" stud, ${((ratio - 0.6) * 100).toFixed(0)} points past the 60% bore limit (IRC R602.6). A nail plate covers the face.`,
      );
    } else if (edge < 0.625 - 1e-6) {
      deviate(
        `Hole edge is ${edge.toFixed(2)}" from the face, ${(0.625 - edge).toFixed(2)}" inside the 5/8" limit (IRC R602.6). A nail plate covers it (UPC 312).`,
      );
    } else if (edge < 1.25 - 1e-6) {
      notes.push(`Nail plate: the hole is ${edge.toFixed(2)}" from the face, inside 1-1/4" (UPC 312).`);
    }
    if (status === "pass" && member.bearing && ratio > 0.4 + 1e-6) {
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
  if (horizontalBore && (member.kind === "stud" || member.id === "plate-bottom")) {
    const plateTop = subfloorTopIn(project) + 1.5;
    const clearance = Math.max(1, project.constraints?.minHoleClearanceAbovePlateIn ?? 2);
    const above = center.y - diameter / 2 - plateTop;
    if (above < clearance - 1e-6) {
      fail(`Hole bottom is ${above.toFixed(2)}" above the bottom plate. The minimum clearance is ${clearance.toFixed(2)}".`);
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

export function findHoles(project: Project, members: Member[], segments: Segment[], built: BuiltRun[] = []): Hole[] {
  const holes: Hole[] = [];
  const byRun = new Map(built.map((run) => [run.spec.id, run]));
  for (const segment of segments) {
    for (const member of members) {
      if (member.id.startsWith("obstacle-")) continue;
      const hit = segmentBox(segment.a, segment.b, member.box);
      if (!hit) continue;
      const at = holeCenter(hit, member.box);
      const diameter = openingDiameter(project, byRun.get(segment.runId), at, segment.size);
      const judgedMember = furredMember(project, member, at);
      const horizontal = Math.abs(segment.b.y - segment.a.y) <= Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z) + 0.2;
      const judged = assessHole(project, judgedMember, at, diameter, horizontal);
      const nearHole = (project.existingHoles ?? []).find((hole) => holeMatches(project, hole, member, at));
      if (nearHole && nearHole.diameterIn + 1e-6 >= diameter) {
        judged.status = "pass";
        judged.notes = [`Existing ${nearHole.diameterIn.toFixed(2)}" hole. Not a new penetration.`];
      } else if (nearHole) {
        judged.status = "fail";
        judged.notes = [
          `Existing hole ${nearHole.id} is ${nearHole.diameterIn.toFixed(2)}" and this ${segment.size}" pipe needs ${diameter.toFixed(2)}" here.`,
        ];
      }
      holes.push({
        id: `${segment.id}:${member.id}`,
        runId: segment.runId,
        segmentId: segment.id,
        memberId: member.id,
        memberLabel: member.label,
        memberKind: member.kind,
        service: segment.service,
        size: segment.size,
        center: at,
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
  const merged = mergeBores(
    project,
    holes.map((hole) => ({ ...hole, member: hole.memberId, at: hole.center })),
    preferHole,
  );
  flagCloseHoles(merged);
  return merged;
}

/** One physical bore keeps the stricter status and the larger opening. */
function preferHole<T extends { status: HoleStatus; diameterIn: number }>(kept: T, next: T): T {
  const rank = (status: HoleStatus) => (status === "fail" ? 3 : status === "deviation" ? 2 : status === "warn" ? 1 : 0);
  if (rank(next.status) !== rank(kept.status)) return rank(next.status) > rank(kept.status) ? next : kept;
  return next.diameterIn > kept.diameterIn + 1e-6 ? next : kept;
}

function furredMember(project: Project, member: Member, center: Vec3): Member {
  if (member.kind !== "stud" && member.kind !== "plate") return member;
  const bump = (project.bumpOuts ?? []).find(
    (box) => center.x >= box.x0 - 0.5 && center.x <= box.x1 + 0.5 && center.y >= box.y0 - 0.5 && center.y <= box.y1 + 0.5,
  );
  if (!bump) return member;
  return {
    ...member,
    depthIn: member.depthIn + bump.depthIn,
    box: { min: { ...member.box.min }, max: { ...member.box.max, z: member.box.max.z + bump.depthIn } },
  };
}

function holeMatches(project: Project, hole: { member: string; center: Vec3; diameterIn: number }, member: Member, at: Vec3): boolean {
  const kind =
    member.id === "plate-bottom" ? "bottom-plate" : member.id.startsWith("plate-top") ? "top-plate" : member.kind === "subfloor" ? "subfloor" : member.kind;
  if (hole.member !== kind) return false;
  if (member.kind === "joist") {
    const along = project.floor.runAxis;
    const perp = perpAxis(along);
    if (Math.abs(at.y - hole.center.y) > 0.5) return false;
    if (Math.abs(at[along] - hole.center[along]) > 0.5) return false;
    return Math.abs(at[perp] - hole.center[perp]) <= joistThickness(project.floor) / 2 + 0.4;
  }
  return dist(hole.center, at) <= hole.diameterIn / 2 + 0.2;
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

interface Chain {
  id: string;
  runId: string;
  service: Segment["service"];
  size: Segment["size"];
  a: Vec3;
  b: Vec3;
}

/**
 * Collinear pieces are one pipe. A vertex dropped where two pipes cross must not
 * turn that pass-through into a joint.
 */
function mergedChains(built: BuiltRun[]): Chain[] {
  const chains: Chain[] = [];
  for (const run of built) {
    const segs = run.segments;
    let i = 0;
    while (i < segs.length) {
      let a = segs[i].a;
      let b = segs[i].b;
      let j = i + 1;
      while (j < segs.length && dist(b, segs[j].a) <= 0.45) {
        if (angleDeg(sub(b, a), sub(segs[j].b, segs[j].a)) >= 11) break;
        b = segs[j].b;
        j += 1;
      }
      if (dist(a, b) >= 0.2) {
        chains.push({
          id: `${run.spec.id}-c${i}`,
          runId: run.spec.id,
          service: run.spec.service,
          size: run.spec.size,
          a,
          b,
        });
      }
      i = Math.max(j, i + 1);
    }
  }
  return chains;
}

function alongChain(points: Vec3[], point: Vec3): number {
  let walked = 0;
  let best = 0;
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const step = dist(points[i - 1], points[i]);
    const prox = segmentProximity(points[i - 1], points[i], point, point);
    if (prox.gap < gap) {
      gap = prox.gap;
      best = walked + Math.min(step, dist(points[i - 1], prox.pointA));
    }
    walked += step;
  }
  return best;
}

function shareEnd(a: Chain, b: Chain): boolean {
  return dist(a.a, b.a) < 0.45 || dist(a.a, b.b) < 0.45 || dist(a.b, b.a) < 0.45 || dist(a.b, b.b) < 0.45;
}

/** The last few inches of a vent that lands on the stack are the sanitary-tee branch, not a second pipe. */
function stackBranch(project: Project, runA: BuiltRun, runB: BuiltRun, pointA: Vec3, pointB: Vec3): boolean {
  const branchOf = (vent: BuiltRun, stack: BuiltRun, at: Vec3) => {
    if (vent.spec.service !== "vent" || vent.spec.id === "air-stack" || stack.spec.id !== "air-stack") return false;
    const end = vent.spec.points[vent.spec.points.length - 1];
    const host = stack.spec.points;
    if (!end || host.length < 2) return false;
    if (segmentProximity(host[0], host[host.length - 1], end, end).gap > 0.6) return false;
    const sized = sizeRow("san-tee", String(stack.spec.size), project.material)?.branch ?? sizeRow("san-tee-reducing", `${stack.spec.size}x${vent.spec.size}`, project.material)?.branch ?? 2.5;
    return dist(at, end) <= sized + 0.35;
  };
  return branchOf(runA, runB, pointA) || branchOf(runB, runA, pointB);
}

function meetsAtJoint(a: Chain, b: Chain, pointA: Vec3, pointB: Vec3): boolean {
  const endOn = (chain: Chain, other: Chain, at: Vec3) => {
    const nearA = dist(at, chain.a) <= 0.55;
    const nearB = dist(at, chain.b) <= 0.55;
    if (!nearA && !nearB) return false;
    const end = nearA && (!nearB || dist(at, chain.a) <= dist(at, chain.b)) ? chain.a : chain.b;
    const host = PIPE_OD[other.size] / 2 + 0.45;
    return segmentProximity(other.a, other.b, end, end).gap <= host;
  };
  return endOn(a, b, pointA) || endOn(b, a, pointB);
}

/** The two legs of one P-trap are the fitting, not two pipes occupying the same space. */
function inTrapBody(project: Project, run: BuiltRun, point: Vec3): boolean {
  const trap = run.fittings.find((fitting) => fitting.kind === "p-trap" || fitting.catalogId === "p-trap");
  if (!trap) return false;
  const fixture = project.fixtures.find((item) => item.drainRunId === run.spec.id);
  const catalog =
    project.catalogFittings === true && (fixture?.kind === "bathtub" || fixture?.kind === "shower")
      ? sizeRow("p-trap", String(run.spec.size), project.material)
      : null;
  // Off: the same plan and rise box the generic route already used.
  // On: A is the horizontal reach and B is the drop, both measured from the figure.
  const spread = catalog?.letters?.inletToOutletFace ?? (run.spec.size >= 2 ? 4.75 : run.spec.size >= 1.5 ? 3 + 55 / 64 : 3.25);
  const height = catalog?.letters?.inletToBottom ?? (run.spec.size >= 2 ? 6 + 19 / 32 : 4 + 5 / 8);
  const plan = Math.hypot(point.x - trap.at.x, point.z - trap.at.z);
  const rise = point.y - trap.at.y;
  return plan <= spread + 0.5 && rise >= -0.5 && rise <= height + 0.5;
}

/**
 * How far from the fitting center the body is the hub, not the pipe barrel.
 * That reach is the catalog leg (center to hub face). A point inside it is on the fitting.
 */
export function fittingReach(material: Material, size: Nominal, fitting: FittingUse): number {
  if (fitting.kind === "existing-hole" || fitting.catalogId === "existing-hole") return 0;
  if (fitting.kind === "p-trap" || fitting.catalogId === "p-trap") {
    const row = sizeRow("p-trap", String(size), material);
    const face = row?.letters?.inletToOutletFace ?? 5;
    const drop = row?.letters?.inletToBottom ?? 4;
    return Math.max(face, drop) * 0.5;
  }
  const keys = [fitting.sizeLabel, String(size)];
  let reach = 0;
  for (const key of keys) {
    const row = sizeRow(fitting.catalogId, key, material);
    if (!row) continue;
    // A branch fitting is recorded on the pipe that enters it. That pipe sees the branch leg, not the run.
    const leg =
      fitting.role === "branch"
        ? Math.max(row.branch ?? 0, row.centerToEnd ?? 0)
        : Math.max(row.centerToEnd ?? 0, row.spigotToEnd ?? 0, row.run ?? 0, row.runUp ?? 0, row.runDown ?? 0, row.branch ?? 0);
    reach = Math.max(reach, leg);
  }
  if (reach > 0.4) return reach;
  try {
    return Math.max(0.85, socketDepth(size, material));
  } catch {
    return 0.85;
  }
}

/**
 * True when `at` sits on the hub, measured along the pipe.
 * The catalog leg is the socket length on the centerline. A point a few inches
 * off to the side of a fitting is the neighboring pipe, not this hub.
 */
export function pointOnHub(material: Material, run: BuiltRun, at: Vec3): boolean {
  const points = run.spec.points;
  if (points.length < 2) return false;
  let onPipe = false;
  for (let i = 1; i < points.length; i++) {
    if (segmentProximity(points[i - 1], points[i], at, at).gap <= 0.6) {
      onPipe = true;
      break;
    }
  }
  if (!onPipe) return false;
  const atStation = alongChain(points, at);
  return run.fittings.some((fitting) => {
    const reach = fittingReach(material, run.spec.size, fitting);
    if (reach <= 0) return false;
    return Math.abs(atStation - alongChain(points, fitting.at)) <= reach + 0.15;
  });
}

/**
 * Catalog hub outside, and only for a tub or shower trap, a closet bend, or a quarter bend.
 * Other fittings, and every fitting when the toggle is off, stay on the generic hub.
 * The closet bend's hub is the 4" end (part 330, hub × spigot, 3×4).
 */
function catalogHubDiameter(project: Project, run: BuiltRun, at: Vec3): number | null {
  if (project.catalogFittings !== true) return null;
  const points = run.spec.points;
  if (points.length < 2) return null;
  const atStation = alongChain(points, at);
  const fixture = project.fixtures.find((item) => item.drainRunId === run.spec.id);
  const tubTrap = fixture?.kind === "bathtub" || fixture?.kind === "shower";
  let best: number | null = null;
  let bestGap = Infinity;
  for (const fitting of run.fittings) {
    const kind = fitting.kind ?? fitting.catalogId;
    const listed = kind === "quarter-bend" || kind === "closet-bend" || (kind === "p-trap" && tubTrap);
    if (!listed) continue;
    const reach = fittingReach(project.material, run.spec.size, fitting);
    if (reach <= 0) continue;
    const gap = Math.abs(atStation - alongChain(points, fitting.at));
    if (gap > reach + 0.15 || gap >= bestGap) continue;
    const nominal: Nominal = kind === "closet-bend" ? 4 : run.spec.size;
    const outside = catalogHubOutsideDiameter(nominal, project.material);
    if (outside === null) continue;
    best = outside;
    bestGap = gap;
  }
  return best;
}

/** Hub outside radius on a fitting, pipe outside radius on the barrel. */
export function pipeBodyRadius(project: Project, run: BuiltRun, at: Vec3): number {
  return bodyRadius(project, run, at);
}

function bodyRadius(project: Project, run: BuiltRun, at: Vec3): number {
  const barrel = PIPE_OD[run.spec.size] / 2;
  if (!pointOnHub(project.material, run, at)) return barrel;
  return (catalogHubDiameter(project, run, at) ?? hubOutsideDiameter(run.spec.size)) / 2;
}

/** Bored diameter. A hole at a fitting has to pass the hub, not the barrel. */
export function openingDiameter(project: Project, run: BuiltRun | undefined, at: Vec3, size: Nominal): number {
  if (run && pointOnHub(project.material, run, at)) {
    return (catalogHubDiameter(project, run, at) ?? hubOutsideDiameter(size)) + project.holeClearanceIn;
  }
  return holeDiameter(size, project.holeClearanceIn);
}

/** Developed length to `at` along this chain, not the first place that coordinate appears. */
function stationOn(points: Vec3[], chain: Chain, at: Vec3): number {
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const step = dist(a, b);
    const on = segmentProximity(chain.a, chain.b, a, a).gap <= 0.5 && segmentProximity(chain.a, chain.b, b, b).gap <= 0.5;
    if (on) {
      const prox = segmentProximity(a, b, at, at);
      if (prox.gap <= 0.5) return walked + Math.min(step, dist(a, prox.pointA));
    }
    walked += step;
  }
  return alongChain(points, at);
}

function sameFittingLeg(project: Project, run: BuiltRun, chainA: Chain, chainB: Chain, a: Vec3, b: Vec3): boolean {
  const reachAt = (chain: Chain, at: Vec3) => {
    const here = stationOn(run.spec.points, chain, at);
    let best = 0;
    let gap = Infinity;
    for (const fitting of run.fittings) {
      const along = Math.abs(here - alongChain(run.spec.points, fitting.at));
      if (along >= gap) continue;
      gap = along;
      best = fittingReach(project.material, run.spec.size, fitting);
    }
    return gap <= best + 0.35 ? best : 0;
  };
  const station = Math.abs(stationOn(run.spec.points, chainA, a) - stationOn(run.spec.points, chainB, b));
  return station < reachAt(chainA, a) + reachAt(chainB, b) + 0.5;
}

export function findCrossings(project: Project, built: BuiltRun[]): Crossing[] {
  const crossings: Crossing[] = [];
  const chains = mergedChains(built);
  const byId = new Map(built.map((run) => [run.spec.id, run]));
  for (let i = 0; i < chains.length; i++) {
    for (let j = i + 1; j < chains.length; j++) {
      const a = chains[i];
      const b = chains[j];
      const same = a.runId === b.runId;
      if (same && shareEnd(a, b)) continue;
      const prox = segmentProximity(a.a, a.b, b.a, b.b);
      if (meetsAtJoint(a, b, prox.pointA, prox.pointB)) continue;
      const runA = byId.get(a.runId);
      const runB = byId.get(b.runId);
      if (!runA || !runB) continue;
      if (stackBranch(project, runA, runB, prox.pointA, prox.pointB)) continue;
      if (same && inTrapBody(project, runA, prox.pointA) && inTrapBody(project, runA, prox.pointB)) continue;
      // Two hubs on one short fitting leg are the same turn, not a second pipe.
      // A run that leaves and comes back is farther along the pipe than those hubs reach.
      if (same && sameFittingLeg(project, runA, a, b, prox.pointA, prox.pointB)) continue;
      // The trap's own U is one fitting. A run that leaves and comes back is longer than this along the pipe.
      if (
        same &&
        Math.abs(stationOn(runA.spec.points, a, prox.pointA) - stationOn(runA.spec.points, b, prox.pointB)) < (a.size >= 2 ? 8 : 6)
      ) {
        continue;
      }
      const ra = bodyRadius(project, runA, prox.pointA);
      const rb = bodyRadius(project, runB, prox.pointB);
      const surface = prox.gap - ra - rb;
      if (surface > 2.5) continue;
      const upper = prox.pointA.y >= prox.pointB.y ? a : b;
      let status: Crossing["status"] = "pass";
      let note = `Outsides clear by ${surface.toFixed(2)}".`;
      if (surface < project.pipeClearanceIn - 1e-6) {
        status = "fail";
        note =
          surface < -0.05
            ? `Pipes overlap by ${(-surface).toFixed(2)}".`
            : `${surface.toFixed(2)}" between the outsides. The pipes need ${project.pipeClearanceIn}" past the outside radii.`;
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

/**
 * 1/4 in/ft is the pass line. From 0.24 in/ft up to that line is a small UPC deviation (amber).
 * Below 0.24 in/ft the slope fails. The tie-in shortfall, in inches, is the separate check.
 */
export const SLOPE_PASS_IN_PER_FT = 0.25;
export const SLOPE_DEVIATION_MIN_IN_PER_FT = 0.24;

export function gradeQuarterSlope(slopeInPerFt: number): "pass" | "deviation" | "fail" {
  if (slopeInPerFt + 1e-4 >= SLOPE_PASS_IN_PER_FT) return "pass";
  if (slopeInPerFt + 1e-4 >= SLOPE_DEVIATION_MIN_IN_PER_FT) return "deviation";
  return "fail";
}

/**
 * Code grade for one slope figure.
 * 3 inch and larger may run at 1/8 in/ft. Below the 1/4 in/ft preference, and at or
 * above that 1/8, is a deviation. Smaller pipe owes 1/4, with the 0.24 amber band.
 */
export function gradeDrainSlope(size: number, slopeInPerFt: number, upc: boolean): "pass" | "deviation" | "warn" | "fail" {
  if (size >= 3) {
    if (slopeInPerFt + 1e-4 >= SLOPE_PASS_IN_PER_FT) return "pass";
    if (slopeInPerFt + 1e-4 >= 0.125) return upc && size >= 4 ? "warn" : "deviation";
    return "fail";
  }
  if (upc && size >= 4) {
    if (slopeInPerFt + 1e-4 >= SLOPE_PASS_IN_PER_FT) return "pass";
    if (slopeInPerFt + 1e-4 >= 0.125) return "warn";
    return "fail";
  }
  return gradeQuarterSlope(slopeInPerFt);
}

/** The level bottom of a P-trap. It is the seal, not a drainage slope. */
function isTrapSeal(points: Vec3[], index: number): boolean {
  const prev = points[index - 2];
  const start = points[index - 1];
  const end = points[index];
  const next = points[index + 1];
  if (!prev || !next) return false;
  if (Math.abs(start.y - end.y) > 0.15) return false;
  const dropped = prev.y > start.y + 0.3 && Math.hypot(prev.x - start.x, prev.z - start.z) < 0.5;
  const rises = next.y > end.y + 0.3 && Math.hypot(next.x - end.x, next.z - end.z) < 0.5;
  return dropped && rises;
}

/** The closet bend's own horizontal leg. It is the fitting, not a drainage slope. */
function isClosetBendLeg(points: Vec3[], index: number): boolean {
  const prev = points[index - 2];
  const start = points[index - 1];
  const end = points[index];
  if (!prev || !start || !end) return false;
  if (Math.abs(start.y - end.y) > 0.15) return false;
  const planIn = Math.hypot(end.x - start.x, end.z - start.z);
  if (planIn < 2 || planIn > 6) return false;
  const vertical = Math.hypot(prev.x - start.x, prev.z - start.z) < 0.5;
  return vertical && prev.y - start.y > 3;
}

export function slopeBudgets(project: Project, built: BuiltRun[], holes: Hole[], crossings: Crossing[]): SlopeBudget[] {
  return built
    .filter((run) => run.spec.service === "drain" && run.spec.id !== "stack" && !run.spec.id.includes("cleanout"))
    .map((run) => budgetFor(project, run, holes, crossings))
    .filter((budget) => budget.lengthIn >= 1);
}

function budgetFor(project: Project, run: BuiltRun, holes: Hole[], crossings: Crossing[]): SlopeBudget {
  const horiz: { a: Vec3; b: Vec3 }[] = [];
  const counted: SlopeSegment[] = [];
  let plan = 0;
  let drop = 0;
  const points = run.spec.points;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (isVertical(sub(b, a))) continue;
    horiz.push({ a, b });
    const planIn = Math.hypot(b.x - a.x, b.z - a.z);
    const fallIn = a.y - b.y;
    plan += planIn;
    drop += fallIn;
    // Under a foot is a fitting leg or a jog. The trap seal and the closet bend's own leg are not drainage.
    // A rolled entry's fall belongs to the approach that feeds it, or the approach looks flat.
    if (planIn < 12 || isTrapSeal(points, i) || isClosetBendLeg(points, i)) {
      const rise = planIn > 0.2 ? (Math.atan2(fallIn, planIn) * 180) / Math.PI : 0;
      const prev = counted[counted.length - 1];
      if (prev && rise >= 20 && planIn < 12) {
        prev.fallIn += fallIn;
        prev.slopeInPerFt = prev.fallIn / (prev.planIn / 12);
      }
      continue;
    }
    counted.push({ planIn, fallIn, slopeInPerFt: fallIn / (planIn / 12), at: { ...a } });
  }
  const worstSegment = counted.reduce<SlopeSegment | undefined>(
    (worst, segment) => (!worst || segment.slopeInPerFt < worst.slopeInPerFt ? segment : worst),
    undefined,
  );
  const required = (plan / 12) * project.slopeInPerFt;
  const radius = PIPE_OD[run.spec.size] / 2;
  const depth = joistDepth(project.floor);
  const joistTop = project.floor.topIn;
  const joistBottom = joistTop - depth;
  const runHoles = holes.filter((hole) => hole.runId === run.spec.id && hole.memberKind === "joist");
  let high = joistTop - project.pipeClearanceIn - radius;
  let low = joistBottom + radius + project.pipeClearanceIn;
  let limitedBy = "joist bay, from the underside of the subfloor to the bottom of the joist";
  if (runHoles.length > 0) {
    const holeR = Math.max(...runHoles.map((hole) => hole.diameterIn)) / 2;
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
  const drainagePlan = counted.reduce((sum, segment) => sum + segment.planIn, 0);
  const drainageFall = counted.reduce((sum, segment) => sum + segment.fallIn, 0);
  const drainageSlope = drainagePlan > 0 ? drainageFall / (drainagePlan / 12) : SLOPE_PASS_IN_PER_FT;
  const upc = project.profile === "upc-wa";
  const slopeGrade = worseSlopeGrade(
    gradeDrainSlope(run.spec.size, drainageSlope, upc),
    worstSegment ? gradeDrainSlope(run.spec.size, worstSegment.slopeInPerFt, upc) : "pass",
  );
  const throughExisting =
    runHoles.some((hole) => hole.notes.some((note) => note.startsWith("Existing"))) &&
    drainageSlope + 1e-4 >= 0.2 &&
    (worstSegment === undefined || worstSegment.slopeInPerFt + 1e-4 >= 0.2);
  if (plan < 1) status = "pass";
  else if ((slopeGrade === "fail" && !throughExisting) || (runHoles.length > 0 && margin < -0.05 && !throughExisting)) status = "fail";
  else if (throughExisting && slopeGrade === "fail") status = "warn";
  else if (slopeGrade !== "pass" || pinched || (tightCrossing && tightCrossing.surfaceClearanceIn < 0.5)) status = "warn";
  return {
    runId: run.spec.id,
    name: run.spec.name,
    service: run.spec.service,
    lengthIn: plan,
    slopeInPerFt: plan > 0 ? drop / (plan / 12) : 0,
    drainageSlopeInPerFt: drainageSlope,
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
    worstSegment,
  };
}

function worseSlopeGrade(
  a: "pass" | "warn" | "deviation" | "fail",
  b: "pass" | "warn" | "deviation" | "fail",
): "pass" | "warn" | "deviation" | "fail" {
  const rank = { pass: 0, warn: 1, deviation: 2, fail: 3 };
  return rank[a] >= rank[b] ? a : b;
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
  if (fitting.illegal) return "fail";
  if (fitting.kind === "cleanout" || fitting.role === "cleanout") return "pass";
  if (fitting.role === "flange" || fitting.role === "closet-bend" || fitting.role === "trap") return "pass";
  if (fitting.catalogId === "san-tee" || fitting.catalogId === "san-tee-reducing") {
    return fitting.dirClass === "H-V" ? "pass" : "fail";
  }
  if (fitting.catalogId === "quarter-bend" && (fitting.dirClass === "H-H" || fitting.dirClass === "V-H")) return "fail";
  if (fitting.catalogId === "vent-ell") return "fail";
  if (fitting.catalogId === "long-sweep" && (fitting.dirClass === "V-H" || fitting.dirClass === "H-H")) return "pass";
  if (fitting.catalogId === "quarter-bend" && fitting.dirClass === "H-V") return "pass";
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
  const holes = findHoles(project, members, built.segments, [built]);
  const framing = framingIssues(project, spec.points, spec.size, routeAnchors(project, spec)).length * 25;
  const fails = hardFailCount(holes, built.fittings, spec.service) + framing;
  return scoreRoute(countJoistAndStudHoles(holes), built.fittings.length, built.lengthIn, fails);
}

function routeAnchors(project: Project, spec: RunSpec): Vec3[] {
  const points: Vec3[] = [];
  for (const fixture of project.fixtures) {
    const drain = project.runs.find((run) => run.id === fixture.drainRunId);
    if (drain?.points[0]) points.push(drain.points[0]);
    points.push(fixture.ventTie);
  }
  if (spec.search?.from) points.push(spec.search.from);
  if (spec.points[0]) points.push(spec.points[0]);
  return points;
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
  const ranked = [...options].sort(compareOptions);
  if (ranked[0]) ranked[0].recommended = true;
  const fewest = [...options].sort((a, b) => a.score.score - b.score.score);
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
  if (search.locked) return [{ id: "manual", label: "Routed", points: spec.points }];
  const from = search.from;
  const join = search.target ? { ...search.target } : stackAt(project, search.joinY);
  const items = [
    { id: "manual", label: "Manual route", points: spec.points },
    {
      id: "in-framing",
      label: search.mode === "vent-to-stack" ? "Up inside the wall" : "Inside the framing",
      points: orthogonalRoute(project, spec, from, join),
    },
  ];
  return items.filter((item, index, all) => {
    const key = item.points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join("|");
    return all.findIndex((other) => other.points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join("|") === key) === index;
  });
}

/** Where a bored joist still has 2" of wood past the hole. */
function boreWindow(project: Project, size: Nominal): { low: number; high: number } | null {
  const holeR = (PIPE_OD[size] + project.holeClearanceIn) / 2;
  const top = project.floor.topIn;
  const bottom = top - joistDepth(project.floor);
  const high = top - 2 - holeR;
  const low = bottom + 2 + holeR;
  if (high < low - 1e-6) return joistClearBand(project, size);
  return { low, high };
}

/** A centered bore in the stud depth keeps 5/8" to each face. */
function fitsStudCavity(project: Project, size: Nominal): boolean {
  const diameter = PIPE_OD[size] + project.holeClearanceIn;
  return wallThickness(project.wall) / 2 - diameter / 2 >= 0.625 - 1e-6;
}

/**
 * The hole sits on the pipe centerline, nearest the member's center.
 * A run that stops at the wall center is judged there, not out at the face.
 */
function holeCenter(hit: { enter: Vec3; exit: Vec3; mid: Vec3 }, box: Box): Vec3 {
  const center = boxCenter(box);
  const chord = sub(hit.exit, hit.enter);
  const travel = Math.abs(chord.x) >= Math.abs(chord.y) && Math.abs(chord.x) >= Math.abs(chord.z)
    ? "x"
    : Math.abs(chord.z) >= Math.abs(chord.y)
      ? "z"
      : "y";
  if (Math.abs(chord[travel]) < 1e-9) return hit.mid;
  const t = Math.max(0, Math.min(1, (center[travel] - hit.enter[travel]) / chord[travel]));
  return lerp(hit.enter, hit.exit, t);
}

/** Axis-aligned path: a stub into the wall, then vertical and sloped runs that stay in the framing. */
function orthogonalRoute(project: Project, spec: RunSpec, from: Vec3, join: Vec3): Vec3[] {
  const along = project.wall.along;
  const perp = perpAxis(along);
  const center = wallCenterPerp(project.wall);
  const points: Vec3[] = [{ ...from }];
  const push = (point: Vec3) => {
    const last = points[points.length - 1];
    if (!last || dist(last, point) > 0.2) points.push({ ...point });
  };
  const samePlan =
    Math.abs(from[along] - join[along]) < 0.35 && Math.abs(from[perp] - join[perp]) < 0.35;
  if (samePlan) {
    push(join);
    return points;
  }

  const entry: Vec3 = { ...from };
  entry[perp] = center;
  if (spec.service === "drain") {
    const stubPlan = Math.abs(from[perp] - center);
    entry.y = from.y - (stubPlan / 12) * project.slopeInPerFt;
  }
  push(entry);
  const alongLen = Math.abs(join[along] - entry[along]);
  const perpLen = Math.abs(join[perp] - center);
  const radius = PIPE_OD[spec.size] / 2;

  if (spec.service === "vent") {
    const rim = (spec.search?.floodRimIn ?? from.y) + 6;
    const rise = Math.max(entry.y, rim, join.y);
    push({ ...entry, y: rise });
    if (alongLen > 0.35) {
      const over: Vec3 = { ...points[points.length - 1] };
      over[along] = join[along];
      push(over);
    }
    if (perpLen > 0.35) {
      const side: Vec3 = { ...points[points.length - 1] };
      side[perp] = join[perp];
      push(side);
    }
    push({ ...join, y: Math.max(join.y, points[points.length - 1].y) });
    return points;
  }

  const joinInWall = join.y >= subfloorTopIn(project) + radius && join.y <= wallTopIn(project) - radius;
  const blocked = crossesAnotherStack(project, spec, entry[along], join[along], center);
  if (fitsStudCavity(project, spec.size) && joinInWall && perpLen < 0.35 && !blocked) {
    const bend: Vec3 = { ...entry, y: entry.y - 2 };
    if (bend.y > subfloorTopIn(project) + radius) push(bend);
    const last = points[points.length - 1];
    const run: Vec3 = { ...join };
    const planLen = Math.hypot(run[along] - last[along], run[perp] - last[perp]);
    run.y = last.y - (planLen / 12) * project.slopeInPerFt;
    push(run);
    return points;
  }

  routeUnderJoists(project, spec, points, push, entry, join, along, perp, center, radius);
  return points;
}

/** True when a wall-centerline run would pass through some other vertical stack. */
function crossesAnotherStack(project: Project, spec: RunSpec, fromAlong: number, toAlong: number, perpAt: number): boolean {
  const along = project.wall.along;
  const perp = perpAxis(along);
  const lo = Math.min(fromAlong, toAlong);
  const hi = Math.max(fromAlong, toAlong);
  for (const run of project.runs) {
    if (run.id === spec.id || run.points.length < 2) continue;
    const a = run.points[0];
    const b = run.points[run.points.length - 1];
    if (Math.abs(a[along] - b[along]) > 0.5 || Math.abs(a[perp] - b[perp]) > 0.5) continue;
    if (Math.abs(a.y - b.y) < 6) continue;
    const at = a[along];
    if (at <= lo + 0.6 || at >= hi - 0.6) continue;
    const need = PIPE_OD[run.size] / 2 + PIPE_OD[spec.size] / 2 + 0.35;
    if (Math.abs(a[perp] - perpAt) < need) return true;
  }
  return false;
}

function bayBetween(project: Project, fromAlong: number, toAlong: number): number {
  const spacing = project.wall.spacingIn > 0 ? project.wall.spacingIn : 16;
  const origin = project.wall.firstCenterIn ?? project.wall.startIn;
  const dir = Math.sign(toAlong - fromAlong) || 1;
  let best = fromAlong + dir * (spacing / 2);
  let bestDist = Infinity;
  for (let i = -2; i < 48; i++) {
    const at = origin + spacing / 2 + i * spacing;
    if ((at - fromAlong) * dir < 1) continue;
    if ((toAlong - at) * dir < spacing * 0.35) continue;
    const gap = Math.abs(at - fromAlong);
    if (gap < bestDist) {
      bestDist = gap;
      best = at;
    }
  }
  return best;
}

/**
 * Drop into a joist bay and run beside the wall, so the drain can pass other stacks
 * and still fall at the job slope. Each horizontal piece, including the 45s, takes that fall.
 */
function routeUnderJoists(
  project: Project,
  spec: RunSpec,
  points: Vec3[],
  push: (point: Vec3) => void,
  entry: Vec3,
  join: Vec3,
  along: "x" | "z",
  perp: "x" | "z",
  center: number,
  radius: number,
): void {
  const dir = Math.sign(join[along] - entry[along]) || 1;
  const bay = bayBetween(project, entry[along], join[along]);
  const dodge = PIPE_OD[project.stack.size] / 2 + radius + Math.max(project.pipeClearanceIn, 0.5);
  const side = center + dodge;
  const swing = Math.abs(side - center);
  const window = boreWindow(project, spec.size);
  const fallOf = (planLen: number) => (planLen / 12) * project.slopeInPerFt;
  const sloped = (point: Vec3) => {
    const last = points[points.length - 1];
    const planLen = Math.hypot(point.x - last.x, point.z - last.z);
    point.y = last.y - fallOf(planLen);
    push(point);
  };

  const neck: Vec3 = { ...entry, y: entry.y - 2 };
  const floorY = subfloorTopIn(project) + radius + 1;
  if (neck.y < floorY) neck.y = Math.max(floorY, entry.y - 0.75);
  if (entry.y - neck.y > 0.35) push(neck);

  const atBay: Vec3 = { ...points[points.length - 1] };
  atBay[along] = bay;
  sloped(atBay);

  const long = Math.max(0, Math.abs(join[along] - bay) - swing);
  const fortyFive = swing * Math.SQRT2;
  const joistFall = fallOf(long + fortyFive * 2);
  let joistEnd = window ? window.high - joistFall : points[points.length - 1].y - joistFall;
  if (window && joistEnd < window.low) joistEnd = window.low;
  const joistStart = joistEnd + joistFall;
  push({ ...points[points.length - 1], y: joistStart });

  const out: Vec3 = { ...points[points.length - 1] };
  out[along] = bay + dir * swing;
  out[perp] = side;
  sloped(out);

  const near: Vec3 = { ...points[points.length - 1] };
  near[along] = join[along] - dir * swing;
  near[perp] = side;
  sloped(near);

  const end: Vec3 = { ...join };
  end[perp] = join[perp];
  sloped(end);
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
    const trapOnRun = run.fittings.some((fitting) => fitting.catalogId === "p-trap");
    if (run.spec.service === "drain" && run.spec.id !== "stack" && !run.spec.id.startsWith("wc") && !isWaterClosetRun(project, run.spec) && !run.spec.omitTrap && !trapOnRun) {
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
