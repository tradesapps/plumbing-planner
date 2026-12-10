import { PIPE_OD } from "../data/fittings";
import { buildMembers, joistThickness, perpAxis } from "../framing";
import { dist, segmentBox, type SegmentHit } from "../geom";
import type { Box, ExistingHole, Member, Nominal, Project, RunSpec, Vec3 } from "../types";

/** A drilled hole may lean this far off the member and still count as square. 1/4 in/ft is about 1.2°. */
export const SQUARE_TOLERANCE_DEG = 2;

/**
 * Search cost of one off-axis bore. It is not a weight: a perturbed set must not
 * make an angled hole cheaper than a square route that already exists.
 * The floor beats a new joist bore plus several fittings. The rest scales with the angle.
 */
export function skewCost(skewDeg: number): number {
  if (skewDeg <= SQUARE_TOLERANCE_DEG) return 0;
  const excess = skewDeg - SQUARE_TOLERANCE_DEG;
  return 240 + excess * excess * 0.5;
}

/** Opening along the member: the round OD stretched by the skew, plus the hole tolerance. */
export function elongatedHoleIn(od: number, skewDeg: number, clearanceIn: number): number {
  const rad = (Math.min(Math.abs(skewDeg), 89) * Math.PI) / 180;
  return od / Math.max(Math.cos(rad), 0.05) + clearanceIn;
}

/** Centerline a 45° elbow needs, and a long-sweep 90°. Matches the router's bend legs. */
const BEND_45_IN = 1.55;
const BEND_90_IN = 3.25;

type Axis = "x" | "y" | "z";

export interface SquareCrossing {
  member: Member;
  axis: Axis;
  skewDeg: number;
  /** Off the drill axis, or square but the kink sits inside the wood plus clearance. */
  reason: "angle" | "bend";
  /** Index of the segment's end point in the polyline. */
  segmentIndex: number;
  /** Point on the chord used to match an existing hole. */
  at: Vec3;
}

export interface SquareNote {
  kind: "jog" | "tight";
  runId: string;
  runName: string;
  member: string;
  detail: string;
}

/** Joist holes go through the thickness. Stud bores go through the 1.5" face or straight through the wall. Plates are vertical. */
export function drillAxes(project: Project, member: Member): Axis[] {
  if (member.kind === "joist") return [perpAxis(project.floor.runAxis)];
  if (member.kind === "plate") return ["y"];
  if (member.kind === "stud") return [project.wall.along, perpAxis(project.wall.along)];
  return [];
}

export function skewFromAxis(dir: Vec3, axis: Axis): number {
  const length = Math.hypot(dir.x, dir.y, dir.z);
  if (length < 1e-9) return 0;
  return (Math.acos(Math.min(1, Math.abs(dir[axis]) / length)) * 180) / Math.PI;
}

function crossesThickness(hit: SegmentHit, region: Box, axis: Axis): boolean {
  const thick = region.max[axis] - region.min[axis];
  if (thick < 0.2) return false;
  return Math.abs(hit.exit[axis] - hit.enter[axis]) >= thick - 0.08;
}

function faceOf(point: Vec3, region: Box, dir: Vec3): Axis | undefined {
  let best: Axis | undefined;
  let score = 0;
  for (const axis of ["x", "y", "z"] as const) {
    const on = Math.abs(point[axis] - region.min[axis]) <= 0.08 || Math.abs(point[axis] - region.max[axis]) <= 0.08;
    if (!on) continue;
    const travel = Math.abs(dir[axis]);
    if (travel >= score) {
      score = travel;
      best = axis;
    }
  }
  return best;
}

function bendLeg(angle: number): number {
  if (angle < 11) return 0;
  return angle < 67 ? BEND_45_IN : BEND_90_IN;
}

function turnDeg(a: Vec3, b: Vec3, c: Vec3): number {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const wx = c.x - b.x;
  const wy = c.y - b.y;
  const wz = c.z - b.z;
  const lu = Math.hypot(ux, uy, uz);
  const lw = Math.hypot(wx, wy, wz);
  if (lu < 0.05 || lw < 0.05) return 0;
  const cos = (ux * wx + uy * wy + uz * wz) / (lu * lw);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

/**
 * Joist, stud, and plate crossings on one polyline.
 * A pipe inside a joist but parallel to it is not a hole. A hole is a chord through the drilled face.
 */
export function crossings(project: Project, points: Vec3[], members = buildMembers(project)): SquareCrossing[] {
  const found: SquareCrossing[] = [];
  const clearance = Math.max(project.pipeClearanceIn, 0);
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    const dir = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    if (Math.hypot(dir.x, dir.y, dir.z) < 0.2) continue;
    for (const member of members) {
      const axes = drillAxes(project, member);
      if (!axes.length) continue;
      const hit = segmentBox(a, b, member.box);
      if (!hit) continue;
      const through = axes.find((axis) => crossesThickness(hit, member.box, axis));
      if (through) {
        const skewDeg = skewFromAxis(dir, through);
        if (skewDeg > SQUARE_TOLERANCE_DEG) {
          found.push({ member, axis: through, skewDeg, reason: "angle", segmentIndex: index, at: hit.mid });
          continue;
        }
        if (bendInBore(points, index, member, through, clearance)) {
          found.push({ member, axis: through, skewDeg, reason: "bend", segmentIndex: index, at: hit.mid });
        }
        continue;
      }
      const enter = faceOf(hit.enter, member.box, dir);
      const exit = faceOf(hit.exit, member.box, { x: -dir.x, y: -dir.y, z: -dir.z });
      if (!enter || !exit || enter === exit) continue;
      if (!axes.includes(enter) && !axes.includes(exit)) continue;
      const axis = axes.slice().sort((p, q) => skewFromAxis(dir, p) - skewFromAxis(dir, q))[0];
      const travel = Math.abs(hit.exit[axis] - hit.enter[axis]);
      if (travel < 0.35) continue;
      const skewDeg = skewFromAxis(dir, axis);
      if (skewDeg > SQUARE_TOLERANCE_DEG) found.push({ member, axis, skewDeg, reason: "angle", segmentIndex: index, at: hit.mid });
    }
  }
  return found;
}

/** The straight run has to clear the wood by the pipe clearance, so the elbow is in the bay. */
function bendInBore(points: Vec3[], index: number, member: Member, axis: Axis, clearance: number): boolean {
  const aligned = (p: Vec3, q: Vec3) => skewFromAxis({ x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, axis) <= SQUARE_TOLERANCE_DEG + 0.05;
  let lo = index - 1;
  let hi = index;
  while (lo > 0 && aligned(points[lo - 1], points[lo])) lo -= 1;
  while (hi < points.length - 1 && aligned(points[hi], points[hi + 1])) hi += 1;
  const outside = (at: number) => {
    const pos = points[at][axis];
    if (pos < member.box.min[axis]) return member.box.min[axis] - pos;
    if (pos > member.box.max[axis]) return pos - member.box.max[axis];
    return -Math.min(pos - member.box.min[axis], member.box.max[axis] - pos);
  };
  for (const at of [lo, hi]) {
    if (at <= 0 || at >= points.length - 1) continue;
    const prev = points[at - 1];
    const next = points[at + 1];
    if (turnDeg(prev, points[at], next) < 11) continue;
    if (outside(at) < clearance - 0.02) return true;
  }
  return false;
}

/**
 * Worst plan (or 3D) skew of a thickness crossing, in degrees.
 * Search edges carry the graph's coarse elevations, so the joist check is the plan angle.
 * The finished pipe is judged in three dimensions, where 1/4 in/ft is about 1.2°.
 * Returns 0 when every crossing is inside the tolerance.
 */
export function segmentSkew(project: Project, a: Vec3, b: Vec3, members: Member[], plan = false): number {
  const full = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const dir = { x: full.x, y: plan ? 0 : full.y, z: full.z };
  if (Math.hypot(dir.x, dir.y, dir.z) < 0.2) return 0;
  let worst = 0;
  for (const member of members) {
    const axes = drillAxes(project, member);
    if (!axes.length) continue;
    const hit = segmentBox(a, b, member.box);
    if (!hit) continue;
    const through = axes.find((axis) => crossesThickness(hit, member.box, axis));
    if (!through) continue;
    const sample = through === "y" || !plan ? full : dir;
    worst = Math.max(worst, skewFromAxis(sample, through));
  }
  return worst > SQUARE_TOLERANCE_DEG ? worst : 0;
}

export function segmentIsSquare(project: Project, a: Vec3, b: Vec3, members: Member[], plan = false): boolean {
  return segmentSkew(project, a, b, members, plan) === 0;
}

/** IRC bore limit the elongated opening is checked against. Engineered joists follow the manufacturer, not the 1/3 rule. */
export function boreLimitIn(member: Member): number {
  if (member.kind === "joist") return member.engineered ? Number.POSITIVE_INFINITY : member.depthIn / 3;
  if (member.kind === "stud" || member.kind === "blocking") return member.depthIn * 0.6;
  if (member.kind === "plate") return member.depthIn;
  return Number.POSITIVE_INFINITY;
}

export interface OpeningFit {
  effectiveIn: number;
  fits: boolean;
  detail: string;
}

function holeOnMember(project: Project, hole: ExistingHole, member: Member, at: Vec3): boolean {
  const kind = member.id === "plate-bottom" ? "bottom-plate" : member.id.startsWith("plate-top") ? "top-plate" : member.kind === "subfloor" ? "subfloor" : member.kind;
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

/** The elongated opening against the existing hole, when one is there, and against the bore limit. */
export function openingFit(project: Project, member: Member, skewDeg: number, size: Nominal, at: Vec3): OpeningFit {
  const effective = elongatedHoleIn(PIPE_OD[size], skewDeg, project.holeClearanceIn);
  const existing = (project.existingHoles ?? []).find((hole) => holeOnMember(project, hole, member, at));
  const limit = boreLimitIn(member);
  const bits: string[] = [];
  let fits = true;
  if (existing && effective > existing.diameterIn + 1e-6) {
    fits = false;
    bits.push(`needs ${effective.toFixed(2)}" along the member and ${existing.id} is ${existing.diameterIn.toFixed(2)}"`);
  } else if (existing) {
    bits.push(`${effective.toFixed(2)}" fits ${existing.id} (${existing.diameterIn.toFixed(2)}")`);
  }
  if (Number.isFinite(limit) && effective > limit + 1e-6) {
    fits = false;
    bits.push(`${effective.toFixed(2)}" exceeds the ${limit.toFixed(2)}" bore limit`);
  } else if (!existing && Number.isFinite(limit)) {
    bits.push(`${effective.toFixed(2)}" is inside the ${limit.toFixed(2)}" bore limit`);
  }
  return { effectiveIn: effective, fits, detail: bits.join("; ") || `${effective.toFixed(2)}" opening` };
}

export function offAxisPenetrations(project: Project): string[] {
  const members = buildMembers(project);
  const notes = project.routeChoices?.square ?? [];
  const lines: string[] = [];
  for (const run of project.runs) {
    if (run.existing) continue;
    const seen = new Set<string>();
    for (const hit of crossings(project, run.points, members)) {
      if (hit.reason !== "angle") continue;
      const key = `${run.id}:${hit.member.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const fit = openingFit(project, hit.member, hit.skewDeg, run.size, hit.at);
      const why = notes.find((note) => note.includes(run.name) && note.includes(hit.member.label) && note.includes("keeps an angled bore"));
      const alternative = why ?? `${run.name} keeps an angled bore at ${hit.member.label}: no square route was left in the graph.`;
      const verdict = fit.fits ? "fits" : "does not fit";
      lines.push(`${run.name} @ ${hit.member.label} ${hit.skewDeg.toFixed(0)}° off square. The opening ${verdict}: ${fit.detail}. Square alternative: ${alternative}`);
    }
  }
  return lines;
}

function holeAnchor(project: Project, member: Member, mid: Vec3): Vec3 | undefined {
  let best: Vec3 | undefined;
  let gap = 1.25;
  for (const hole of project.existingHoles ?? []) {
    const center = hole.center;
    if (center.x < member.box.min.x - 0.5 || center.x > member.box.max.x + 0.5) continue;
    if (center.y < member.box.min.y - 0.75 || center.y > member.box.max.y + 0.75) continue;
    if (center.z < member.box.min.z - 0.5 || center.z > member.box.max.z + 0.5) continue;
    const distance = Math.hypot(center.x - mid.x, center.y - mid.y, center.z - mid.z);
    if (distance < gap) {
      gap = distance;
      best = center;
    }
  }
  return best;
}

function elevation(a: Vec3, b: Vec3): number {
  const plan = Math.hypot(b.x - a.x, b.z - a.z);
  if (plan < 0.2) return 90;
  return (Math.abs(Math.atan2(b.y - a.y, plan)) * 180) / Math.PI;
}

function dedupe(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && dist(last, point) < 0.12) continue;
    out.push(point);
  }
  return out;
}

function fitsElbows(points: Vec3[]): boolean {
  for (let i = 1; i < points.length - 1; i++) {
    const need = bendLeg(turnDeg(points[i - 1], points[i], points[i + 1]));
    if (need === 0) continue;
    if (dist(points[i - 1], points[i]) + 0.05 < need) return false;
    if (dist(points[i], points[i + 1]) + 0.05 < need) return false;
  }
  return true;
}

/** Off-axis moves in the bay, then the drill axis, so the bore itself is one straight square segment. */
function leadIn(from: Vec3, to: Vec3, axis: Axis): Vec3[] {
  const points: Vec3[] = [];
  const cursor = { ...from };
  for (const key of ["x", "z"] as const) {
    if (key === axis) continue;
    if (Math.abs(to[key] - cursor[key]) < 0.12) continue;
    cursor[key] = to[key];
    points.push({ ...cursor });
  }
  if (dist(cursor, to) > 0.12) points.push({ ...to });
  else if (points.length) points[points.length - 1] = { ...to };
  else points.push({ ...to });
  return points;
}

function leadOut(from: Vec3, to: Vec3, axis: Axis): Vec3[] {
  const mid = { ...from, [axis]: to[axis] };
  if (axis !== "y") mid.y = from.y;
  const points: Vec3[] = [];
  if (dist(from, mid) > 0.12) points.push({ ...mid });
  let cursor = points.length ? { ...points[points.length - 1] } : { ...from };
  for (const key of ["x", "z"] as const) {
    if (key === axis) continue;
    if (Math.abs(to[key] - cursor[key]) < 0.12) continue;
    cursor = { ...cursor, [key]: to[key] };
    points.push({ ...cursor });
  }
  if (dist(cursor, to) > 0.12) points.push({ ...to });
  return points;
}

function gradeBetween(points: Vec3[], y0: number, y1: number): void {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  points[0].y = y0;
  if (total < 0.2) {
    for (const point of points) point.y = y0;
    points[points.length - 1].y = y1;
    return;
  }
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    walked += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    points[i].y = y0 + (y1 - y0) * (walked / total);
  }
}

type JogMiss = "short" | "roll" | "miss";

function tightDetail(run: RunSpec, hit: SquareCrossing, why: JogMiss): string {
  const where = `${run.name} keeps an angled bore at ${hit.member.label}`;
  if (why === "roll") return `${where}: a square jog would flatten the rolled branch.`;
  if (why === "miss") return `${where}: the square jog still meets the member.`;
  return `${where}: the bay is shorter than the elbow, so the square jog does not fit.`;
}

/**
 * Replace one angled crossing with a square bore.
 * The elbows land in the bays. A miss leaves the angled pipe in place.
 */
function tryJog(project: Project, run: RunSpec, hit: SquareCrossing, points: Vec3[]): true | JogMiss {
  const index = hit.segmentIndex;
  const a = points[index - 1];
  const b = points[index];
  if (!a || !b) return "miss";
  const axis = hit.axis;
  const span = b[axis] - a[axis];
  if (Math.abs(span) < 0.3) return "short";
  const dir = Math.sign(span) || 1;
  const clearance = Math.max(project.pipeClearanceIn, 0.25);
  const near = dir > 0 ? hit.member.box.min[axis] : hit.member.box.max[axis];
  const far = dir > 0 ? hit.member.box.max[axis] : hit.member.box.min[axis];
  const p0at = near - dir * clearance;
  const p1at = far + dir * clearance;
  const between = (at: number) => (at - a[axis]) * (b[axis] - at) >= -0.05;
  if (!between(p0at) || !between(p1at)) return "short";
  const chord = segmentBox(a, b, hit.member.box);
  if (!chord) return "miss";
  const anchor = holeAnchor(project, hit.member, chord.mid) ?? chord.mid;
  const yAt = (at: number) => a.y + ((b.y - a.y) * (at - a[axis])) / span;
  const p0: Vec3 = { x: anchor.x, y: axis === "y" ? p0at : yAt(p0at), z: anchor.z };
  const p1: Vec3 = { x: anchor.x, y: axis === "y" ? p1at : yAt(p1at), z: anchor.z };
  p0[axis] = p0at;
  p1[axis] = p1at;
  if (axis !== "y") {
    const boreLen = Math.abs(p1at - p0at);
    // Stay inside the tolerance. Clamping to the limit itself rounds back over 2°.
    const maxDy = Math.tan(((SQUARE_TOLERANCE_DEG - 0.05) * Math.PI) / 180) * boreLen;
    const dy = p1.y - p0.y;
    if (Math.abs(dy) > maxDy) {
      const sign = Math.sign(dy) || -1;
      const mid = (p0.y + p1.y) / 2;
      p0.y = mid - (sign * maxDy) / 2;
      p1.y = mid + (sign * maxDy) / 2;
    }
  }
  const incoming = leadIn(a, p0, axis);
  const outgoing = leadOut(p1, b, axis);
  const body = dedupe([a, ...incoming, p1, ...outgoing]);
  if (body.length < 2 || dist(body[0], a) > 0.05 || dist(body[body.length - 1], b) > 0.05) return "short";
  if (axis !== "y") {
    const at0 = body.findIndex((point) => dist(point, p0) < 0.15);
    const at1 = body.findIndex((point) => dist(point, p1) < 0.15);
    if (at0 < 0 || at1 < at0) return "short";
    gradeBetween(body.slice(0, at0 + 1), a.y, p0.y);
    body[at0].y = p0.y;
    body[at1].y = p1.y;
    gradeBetween(body.slice(at1), p1.y, b.y);
  }
  const shaped = dedupe(body);
  if (shaped.length < 2 || dist(shaped[0], a) > 0.05 || dist(shaped[shaped.length - 1], b) > 0.05) return "short";
  if (run.service === "drain" && index === points.length - 1 && elevation(a, b) >= 22 && Math.abs(elevation(shaped[shaped.length - 2], shaped[shaped.length - 1]) - elevation(a, b)) > 6) {
    return "roll";
  }
  const prev = index > 1 ? points[index - 2] : undefined;
  const next = index + 1 < points.length ? points[index + 1] : undefined;
  const check = dedupe([...(prev ? [prev] : []), ...shaped, ...(next ? [next] : [])]);
  if (!fitsElbows(check)) return "short";
  const still = crossings(project, shaped, [hit.member]).some((item) => item.reason === "angle");
  if (still) return "miss";
  points.splice(index - 1, 2, ...shaped);
  return true;
}

function pushBend(project: Project, points: Vec3[], hit: SquareCrossing): boolean {
  const index = hit.segmentIndex;
  const point = points[index];
  if (!point || index < 1 || index >= points.length - 1) return false;
  const axes = drillAxes(project, hit.member);
  const clearance = Math.max(project.pipeClearanceIn, 0.25);
  let choice: { axis: Axis; target: number; move: number } | undefined;
  for (const axis of axes) {
    const low = hit.member.box.min[axis] - clearance;
    const high = hit.member.box.max[axis] + clearance;
    if (point[axis] <= low + 0.02 || point[axis] >= high - 0.02) continue;
    const toLow = point[axis] - low;
    const toHigh = high - point[axis];
    const target = toLow <= toHigh ? low : high;
    const move = Math.abs(target - point[axis]);
    if (!choice || move < choice.move) choice = { axis, target, move };
  }
  if (!choice || choice.move > 2) return false;
  const inWood = (at: Vec3) =>
    at.x > hit.member.box.min.x - 0.05 &&
    at.x < hit.member.box.max.x + 0.05 &&
    at.y > hit.member.box.min.y - 0.05 &&
    at.y < hit.member.box.max.y + 0.05 &&
    at.z > hit.member.box.min.z - 0.05 &&
    at.z < hit.member.box.max.z + 0.05;
  const inside = inWood;
  let lo = index;
  let hi = index;
  while (lo > 0 && inside(points[lo - 1])) lo -= 1;
  while (hi < points.length - 1 && inside(points[hi + 1])) hi += 1;
  const held = points.map((item) => ({ ...item }));
  for (let i = lo; i <= hi; i++) points[i][choice.axis] = choice.target;
  const still = crossings(project, points, [hit.member]).some((item) => item.member.id === hit.member.id && (item.reason === "angle" || item.reason === "bend"));
  const legOk = [lo, hi].every((at) => {
    if (at <= 0 || at >= points.length - 1) return true;
    const need = bendLeg(turnDeg(points[at - 1], points[at], points[at + 1]));
    const prevOk = dist(points[at - 1], points[at]) + 0.05 >= Math.min(need, dist(held[at - 1], held[at]));
    const nextOk = dist(points[at], points[at + 1]) + 0.05 >= Math.min(need, dist(held[at], held[at + 1]));
    return prevOk && nextOk;
  });
  if (still || !legOk) {
    for (let i = 0; i < points.length; i++) {
      points[i].x = held[i].x;
      points[i].y = held[i].y;
      points[i].z = held[i].z;
    }
    return false;
  }
  return true;
}

/**
 * Square every joist hole, stud bore, and plate crossing.
 * A jog adds the elbows in the bays. A tight bay is one where those elbows do not fit.
 */
export function squareRuns(project: Project): SquareNote[] {
  const members = buildMembers(project);
  const notes: SquareNote[] = [];
  for (const run of project.runs) {
    if (run.existing || run.points.length < 2) continue;
    const nudged = new Set<string>();
    for (let guard = 0; guard < 8; guard++) {
      const bend = crossings(project, run.points, members).find((item) => item.reason === "bend" && !nudged.has(`${item.segmentIndex}:${item.member.id}`));
      if (!bend) break;
      const key = `${bend.segmentIndex}:${bend.member.id}`;
      if (!pushBend(project, run.points, bend)) {
        nudged.add(key);
        continue;
      }
      notes.push({
        kind: "jog",
        runId: run.id,
        runName: run.name,
        member: bend.member.label,
        detail: `${run.name} bends in the bay at ${bend.member.label}, clear of the bore.`,
      });
    }
    const stuck = new Set<string>();
    for (let guard = 0; guard < 12; guard++) {
      const hit = crossings(project, run.points, members).find((item) => item.reason === "angle" && !stuck.has(`${item.segmentIndex}:${item.member.id}`));
      if (!hit) break;
      const key = `${hit.segmentIndex}:${hit.member.id}`;
      const jog = tryJog(project, run, hit, run.points);
      if (jog !== true) {
        stuck.add(key);
        notes.push({
          kind: "tight",
          runId: run.id,
          runName: run.name,
          member: hit.member.label,
          detail: tightDetail(run, hit, jog),
        });
        continue;
      }
      notes.push({
        kind: "jog",
        runId: run.id,
        runName: run.name,
        member: hit.member.label,
        detail: `${run.name} crosses ${hit.member.label} on a square bore. The bends sit in the bay.`,
      });
    }
  }
  return notes;
}

export function formatSquareNote(note: SquareNote): string {
  return note.detail;
}
