import { catalogHubOutsideDiameter, catalogTrap, PIPE_OD, sizeRow, socketDepth } from "../data/fittings";
import type { Material, Nominal } from "../types";
import type { PortNetwork, PortPoint } from "./port-network-checker";
import type { Lane3Site } from "./site";

const EPS = 1e-6;

export function wyeRow(run: number, branch: number, material: Material = "ABS") {
  return run === branch ? sizeRow("wye", String(run), material)
    : sizeRow("wye-reducing", `${run}x${branch}`, material);
}

// Charlotte DC-DWV pp.32–35 dimension the vent bends to the socket
// shoulder. Include insertion depth once to reserve the outside face.
export function ventBendFace(part: string, size: number, material: Material) {
  const stop = sizeRow(part, String(size), material)?.centerToEnd;
  return stop === undefined ? undefined : stop + socketDepth(size as Nominal, material);
}

/** Part 400, p.36. A is the branch stop and longer run leg. B spans
 * both run stops. Reserve the larger leg on both sides and account for
 * any flush bushing (107, p.18). Confirm the selected fitting in field. */
export function ventTeeFace(body: number, pipe: number, leg: "run" | "branch", material: Material) {
  const row = sizeRow("san-tee", String(body), material);
  if (!row?.run || !row.branch) return undefined;
  const stop = leg === "branch" ? row.branch : Math.max(row.branch, row.run - row.branch);
  const extra = pipe < body ? sizeRow("bushing", `${body}x${pipe}`, material)?.letters?.c : 0;
  if (extra === undefined) return undefined;
  return stop + Math.max(socketDepth(body as Nominal, material), extra + socketDepth(pipe as Nominal, material));
}

export function insideWall(point: PortPoint, radius: number, site: Lane3Site) {
  return site.members.some(m => m.kind === "plate" && m.id === "plate-bottom" &&
    (["x", "z"] as const).every(k => point[k] >= m.box.min[k] + radius - EPS &&
      point[k] <= m.box.max[k] - radius + EPS));
}

function angle(a: PortPoint, b: PortPoint, plan: boolean) {
  const ay = plan ? 0 : a.y, by = plan ? 0 : b.y;
  const cosine = -(a.x * b.x + ay * by + a.z * b.z) /
    (Math.hypot(a.x, ay, a.z) * Math.hypot(b.x, by, b.z));
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
}

/** Geometric clocking, looking downstream. Project the branch onto the
 * plane normal to the run, then measure upward from the horizontal on
 * that side. Includes grade; this is not a specified catalog assembly. */
export function wyeOrientation(run: PortPoint, branch: PortPoint) {
  const h = Math.hypot(run.x, run.z);
  if (h < EPS) return { side: "vertical run", rollDegrees: null };
  const right = (run.x * branch.z - run.z * branch.x) / h;
  const up = (h * branch.y - run.y * (run.x * branch.x + run.z * branch.z) / h) /
    Math.hypot(h, run.y);
  return { side: Math.abs(right) < EPS ? "inline" : right > 0 ? "right" : "left",
    rollDegrees: Math.atan2(up, Math.abs(right)) * 180 / Math.PI };
}

// Review bands on exposed pipe, not plumbing-code limits or field tolerances.
export function fitDifficulty(gapIn: number | null) {
  if (gapIn === null) return "unknown";
  if (gapIn < -EPS) return "overlap";
  if (gapIn < 1 / 16) return "near contact";
  if (gapIn < 0.25) return "tight";
  return gapIn < 0.5 ? "close" : "more room";
}

/** Dimensional review of a connected network, separate from code screening.
 * All-hub parts only. A positive gap is exposed pipe, not the cut length.
 * This cannot approve a layout or establish wet-vent eligibility. */
export function auditFittingSpace(network: PortNetwork, site?: Lane3Site, material: Material = "ABS") {
  const ports = new Map(network.ports.map(p => [p.id, p]));
  const mate = new Map<string, string>();
  for (const { aPortId: a, bPortId: b } of network.connections) {
    mate.set(a, b);
    mate.set(b, a);
  }
  const pipes = new Map(network.pipes.flatMap(p => [p.fromPortId, p.toPortId].map(k => [k, p] as const)));
  const faces = new Map<string, number | undefined>();
  const blockers: string[] = [], review: string[] = [];
  // A bore allows a pipe to cross a stud, not a fixture connection inside it.
  for (const f of network.fixtures) {
    if (site?.fixtureOutlets[f.id] !== "wall") continue;
    const p = ports.get(f.drainPortId)!.point;
    const stud = site.members.find(m => m.kind === "stud" && (["x", "y", "z"] as const)
      .every(k => p[k] >= m.box.min[k] && p[k] <= m.box.max[k]));
    if (stud) blockers.push(`${f.id} outlet lies inside ${stud.id}`);
  }
  const wyes: ({ id: string; point: PortPoint; onMain: boolean } & ReturnType<typeof wyeOrientation>)[] = [];
  const turns: { id: string; degrees: number; nominalDegrees: number; part?: string }[] = [];
  for (const fitting of network.fittings) {
    const { id, type } = fitting;
    const ends = fitting.ports.map(({ role, portId }) => {
      faces.set(portId, undefined);
      return { role, portId, axis: ports.get(portId)!.axis, pipe: pipes.get(mate.get(portId)!) };
    });
    const at = (role: string) => ends.find(e => e.role === role);
    const size = ends.find(e => e.pipe)?.pipe?.sizeIn;
    if (!size) continue;
    if (type === "elbow") {
      const a = at("in")!, b = at("out")!;
      const air = ends.some(e => e.pipe?.service === "dry-vent");
      const degrees = angle(a.axis, b.axis, false);
      // Grade changes the spatial angle. Only project graded drains onto plan.
      const graded = (p: PortPoint) => Math.abs(p.y) <= 1 / 48 + EPS;
      const vertical = (p: PortPoint) => Math.hypot(p.x, p.z) < EPS;
      const nominalDegrees = air ? degrees : graded(a.axis) && graded(b.axis) ? angle(a.axis, b.axis, true)
        : (vertical(a.axis) && graded(b.axis)) || (vertical(b.axis) && graded(a.axis)) ? 90 : degrees;
      const part = Math.abs(nominalDegrees - 22.5) < EPS ? "sixteenth-bend"
        : Math.abs(nominalDegrees - 45) < EPS ? "eighth-bend"
        : Math.abs(nominalDegrees - 90) < EPS ? air ? "vent-ell"
        : vertical(b.axis) ? "quarter-bend" : vertical(a.axis) ? "long-sweep" : undefined : undefined;
      turns.push({ id, degrees, nominalDegrees, part });
      if (!part) blockers.push(`${id} has no matching catalog bend`);
      else for (const end of ends) faces.set(end.portId, air
        ? ventBendFace(part, size, material) : sizeRow(part, String(size), material)?.centerToEnd);
    } else if (type === "p-trap") {
      const trap = catalogTrap(size as Nominal, material);
      if (!trap || Math.abs(at("out")!.axis.y) > 1 / 48 + EPS) {
        blockers.push(`${id} needs a catalog trap with a horizontal outlet`);
        continue;
      }
      faces.set(at("in")!.portId, trap.inletToBottom - trap.outletToBottom);
      faces.set(at("out")!.portId, trap.inletToOutletFace);
    } else {
      const takeoff = type === "vent-takeoff";
      const upstream = at(takeoff ? "drain-in" : "run-in")!;
      const downstream = at(takeoff ? "drain-out" : "run-out")!;
      const branch = at(takeoff ? "vent" : "branch-in")!;
      const run = downstream.pipe?.sizeIn ?? upstream.pipe?.sizeIn;
      const side = branch.pipe?.sizeIn;
      if (!run || !side) continue;
      if (type === "wye") wyes.push({ id, point: ports.get(downstream.portId)!.point,
        onMain: !!downstream.pipe?.id.startsWith("main."), ...wyeOrientation(downstream.axis, branch.axis) });
      // An air tee may combine smaller headers into a larger stack.
      // Reserve the large tee body and a flush bushing on each smaller
      // inlet. A reducing sanitary tee has the opposite size arrangement.
      if (type === "tee") {
        const body = Math.max(...ends.map(end => end.pipe?.sizeIn ?? 0));
        for (const end of ends) {
          if (end.pipe) faces.set(end.portId, ventTeeFace(body, end.pipe.sizeIn, end === branch ? "branch" : "run", material));
        }
        if (ends.some(end => end.pipe && end.pipe.sizeIn !== body)) review.push(`${id} reserves a ${body} in tee and flush bushing envelopes pending vent fitting selection`);
        continue;
      }
      const row = type === "wye" ? wyeRow(run, side, material)
        : run === side ? sizeRow("san-tee", String(run), material)
        : sizeRow("san-tee-reducing", `${run}x${side}`, material);
      if (takeoff) review.push(`${id} uses a tee envelope pending actual takeoff selection`);
      if (type === "wye" && !(Math.abs(angle(branch.axis, downstream.axis, true) - 45) <= EPS))
        blockers.push(`${id} requires a 45 degree wye in plan`);
      faces.set(upstream.portId, row?.runUp ?? row?.run);
      faces.set(downstream.portId, row?.runDown ?? row?.run);
      faces.set(branch.portId, row?.branch);
    }
  }
  for (const joint of network.connections) {
    if (faces.has(joint.aPortId) && faces.has(joint.bPortId))
      blockers.push(`${joint.aPortId} and ${joint.bPortId} have no hub spacing`);
  }
  const pieces = network.pipes.map(pipe => {
    const a = ports.get(pipe.fromPortId)!.point, b = ports.get(pipe.toPortId)!.point;
    const lengthIn = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const size = pipe.sizeIn as Nominal;
    if (site && pipe.service === "dry-vent" && Math.min(a.y, b.y) < 0 && Math.max(a.y, b.y) >= 0) {
      const t = -a.y / (b.y - a.y);
      const crossing = { x: a.x + t * (b.x - a.x), y: 0, z: a.z + t * (b.z - a.z) };
      if (!insideWall(crossing, PIPE_OD[size] / 2, site))
        blockers.push(`${pipe.id} rises outside the modeled wall without a verified enclosure`);
    }
    const from = mate.get(pipe.fromPortId)!, to = mate.get(pipe.toPortId)!;
    const fromFaceIn = faces.has(from) ? faces.get(from) : 0;
    const toFaceIn = faces.has(to) ? faces.get(to) : 0;
    // "wet-vent" is the checker graph tag for a drain that also carries air.
    const piece = { pipeId: pipe.id, sizeIn: pipe.sizeIn, lengthIn, fromFaceIn, toFaceIn,
      service: pipe.drainFlow ? "drain" : pipe.service,
      supplementalVent: pipe.service === "wet-vent" || !!network.supplementalVentPipeIds?.includes(pipe.id) };
    if (fromFaceIn === undefined || toFaceIn === undefined || !sizeRow("coupling", String(size), material)) {
      review.push(`${pipe.id} has incomplete fitting dimensions`);
      return { ...piece, gapIn: null, cutIn: null, difficulty: fitDifficulty(null) };
    }
    // A bore sized for the pipe cannot also contain a larger fitting hub.
    const hub = catalogHubOutsideDiameter(size, material);
    if (site && hub) for (const use of pipe.penetrations ?? []) {
      const hole = network.proposedOpenings?.find(o => o.id === use.openingId) ??
        site.openings.find(o => o.id === use.openingId);
      const member = site.members.find(m => m.id === use.memberId);
      if (!hole || !member || hole.diameterIn >= hub) continue;
      const k = hole.axis, span = b[k] - a[k];
      if (Math.abs(span) <= EPS) continue;
      const entry = ((span > 0 ? member.box.min : member.box.max)[k] - a[k]) / span;
      const exit = ((span > 0 ? member.box.max : member.box.min)[k] - a[k]) / span;
      if ((fromFaceIn && fromFaceIn > entry * lengthIn + EPS) ||
          (toFaceIn && toFaceIn > (1 - exit) * lengthIn + EPS))
        blockers.push(`${pipe.id} fitting reaches undersized ${hole.id}`);
    }
    const gapIn = lengthIn - fromFaceIn - toFaceIn;
    if (gapIn < -EPS) blockers.push(`${pipe.id} has overlapping hubs`);
    const cutIn = gapIn < -EPS ? null : gapIn + (Number(faces.has(from)) + Number(faces.has(to))) * socketDepth(size, material);
    return { ...piece, gapIn, cutIn, difficulty: fitDifficulty(gapIn) };
  });
  return { status: blockers.length ? "blocked" as const : "needs_review" as const,
    material, blockers, review, pieces, turns, wyes };
}
