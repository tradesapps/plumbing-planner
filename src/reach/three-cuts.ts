import { checkGrade, fallThreshold, fallReport } from "./three-grade";
import {
  checkLimits,
  margins,
  restrictedSlide,
  type CutLimits,
  type Shortfall,
} from "./cut-limits";
import { Vector3 } from "three";
import {
  build,
  frame,
  leg,
  RAD,
  wrap,
  TRAP_FACE,
  RISE,
  MAX_GAP,
  DEPTH,
  fixedBy,
  conflict,
  inletCut,
  type Target,
  type Pose,
  type Part,
} from "./model";
import { adopt, type Session } from "./session";

export type Placement = {
  pose: Pose;
  leadCut: number;
  connectorCut: number;
  tailCut: number;
  error: number;
  degrees: number;
};
type Status =
  | "connector fall"
  | "outlet fall"
  | "held"
  | "off plane"
  | "outside angle"
  | "length limits"
  | "unverified";
export type Probe = { heading: number } & (
  | { status: "found"; choice: Placement }
  | { status: Status }
  | { status: "stock"; failed: Shortfall[] }
  | {
      status: "parallel" | "tangent";
      span: {
        min: number;
        max: number;
        minOpen: boolean;
        maxOpen: boolean;
        connectorPerInlet: number;
        tailPerInlet: number;
        midpoint: Placement;
      };
    }
);

function verify(
  s: Session,
  t: Target,
  heading: number,
  v: Vector3,
  lead: number,
  gap: number,
  tail: number,
): Probe {
  const { pose: p, locks } = s,
    { i, zero, side } = frame(heading),
    u = t.axis.clone().normalize();
  const a = p.angle * RAD,
    c = Math.cos(a),
    radial = v.clone().addScaledVector(i, -c).normalize();
  const normal = i.clone().cross(radial),
    reverse = i.clone().multiplyScalar(Math.sin(a)).addScaledVector(radial, -c);
  const pose: Pose = {
    ...p,
    trap: heading,
    roll: fixedBy(locks, "first")
      ? p.roll
      : wrap(Math.atan2(v.dot(side), v.dot(zero)) / RAD),
    turn: fixedBy(locks, "last")
      ? p.turn
      : wrap(Math.atan2(u.dot(normal), u.dot(reverse)) / RAD),
    lead: fixedBy(locks, "lead") ? p.lead : Math.min(36, lead),
    tail: fixedBy(locks, "tail") ? p.tail : Math.min(36, tail),
    gap: fixedBy(locks, "pipe") ? p.gap : Math.min(MAX_GAP, Math.max(0, gap)),
  };
  if (conflict(p, pose, locks)) return { heading, status: "held" };
  const m = build(pose),
    error = m.point.distanceTo(t.point),
    degrees = Math.atan2(m.axis.clone().cross(u).length(), m.axis.dot(u)) / RAD;
  if (!(error <= 1e-7 && degrees <= 1e-6))
    return { heading, status: fixedBy(locks, "lead") ? "held" : "unverified" };
  return {
    heading,
    status: "found",
    choice: {
      pose,
      leadCut: inletCut(pose)!,
      connectorCut: m.cut,
      tailCut: m.tailCut!,
      error,
      degrees,
    },
  };
}

// Use inlet exposure x for both trades. Connector gap and tail
// exposure are affine in x, with coefficients determined by the axes.
function trade(
  s: Session,
  t: Target,
  heading: number,
  h: Vector3,
  u: Vector3,
  q: Vector3,
  parallel: boolean,
  station?: number,
): Probe {
  const a = s.pose.angle * RAD,
    c = Math.cos(a),
    f = leg(s.pose.angle);
  let v: Vector3, g0: number, dg: number, b: number;
  if (parallel) {
    const along = q.dot(h),
      r = q.clone().addScaledVector(h, -along);
    const D = r.length() / Math.sin(a);
    g0 = D - 2 * f;
    dg = 0;
    if (g0 < -1e-8 || g0 > MAX_GAP + 1e-8)
      return { heading, status: "length limits" };
    v = h
      .clone()
      .multiplyScalar(c)
      .addScaledVector(r, 1 / D);
    b = along - D * c - TRAP_FACE - 2 * f;
  } else {
    const n = h.clone().cross(u).normalize();
    if (Math.abs(n.dot(q)) > 1e-7) return { heading, status: "off plane" };
    const d = h.dot(u),
      k = c / (1 + d),
      B = q.dot(n.cross(h)) / h.clone().cross(u).length(),
      A = q.dot(h) - B * d;
    // q = A h + B u, v=k(h+u). Each added inch of inlet
    // removes 1/k of connector and adds one inch at the outlet.
    v = h.clone().add(u).multiplyScalar(k);
    g0 = (A - TRAP_FACE - f) / k - 2 * f;
    dg = -1 / k;
    b = B - A + TRAP_FACE;
  }
  const dt = parallel ? -1 : 1;
  let lo = Math.max(
    0,
    parallel ? b - 36 : -b,
    dg ? (MAX_GAP - g0) / dg : -Infinity,
  );
  let hi = Math.min(36, parallel ? b : 36 - b, dg ? -g0 / dg : Infinity);
  if (lo > hi + 1e-9) return { heading, status: "length limits" };
  if (lo > hi) lo = hi;
  if (fixedBy(s.locks, "lead")) {
    const held = s.pose.lead!;
    if (held < lo - 1e-8 || held > hi + 1e-8)
      return { heading, status: "held" };
    lo = hi = held;
  }
  const valid = (x: number) => x > 1e-11 && b + dt * x > 1e-11;
  const min = lo + 2 * DEPTH,
    max = hi + 2 * DEPTH;
  const minOpen = !valid(lo),
    maxOpen = !valid(hi);
  const at = (x: number) =>
    verify(s, t, heading, v, x, g0 + dg * x, b + dt * x);
  if (!valid((lo + hi) / 2)) return { heading, status: "length limits" };
  if (station !== undefined) {
    if (
      !Number.isFinite(station) ||
      station < min - 1e-10 ||
      station > max + 1e-10
    )
      return { heading, status: "length limits" };
    const x = Math.min(hi, Math.max(lo, station - 2 * DEPTH));
    if (!valid(x)) return { heading, status: "length limits" };
    return at(x);
  }
  const mid = at((lo + hi) / 2);
  if (mid.status !== "found") return mid;
  return {
    heading,
    status: parallel ? "parallel" : "tangent",
    span: {
      min,
      max,
      minOpen,
      maxOpen,
      connectorPerInlet: dg,
      tailPerInlet: dt,
      midpoint: mid.choice,
    },
  };
}

function specialHeadings(s: Session, t: Target) {
  if (fixedBy(s.locks, "trap")) return [s.pose.trap!];
  const u = t.axis.clone().normalize(),
    rho = Math.hypot(u.x, u.y),
    d = Math.cos(2 * s.pose.angle * RAD);
  // A vertical axis with 45° bends gives tangency at every
  // heading, but q can lie in the forward plane at only its bearing.
  if (rho < 1e-12)
    return s.pose.angle === 45
      ? [wrap(Math.atan2(t.point.y, t.point.x) / RAD)]
      : [];
  const yaw = Math.atan2(u.y, u.x) / RAD;
  const list = Math.abs(u.z) < 1e-10 ? [wrap(yaw)] : [];
  if (rho >= d - 1e-13) {
    const delta = rho <= d + 1e-14 ? 0 : Math.acos(d / rho) / RAD;
    list.push(wrap(yaw + delta), wrap(yaw - delta));
  }
  return [...new Set(list)];
}

export function threeCutsAt(
  s: Session,
  t: Target,
  heading: number,
  station?: number,
  limits?: CutLimits,
  minimum?: number,
): Probe {
  if (limits !== undefined) checkLimits(limits);
  const r = unlimited(s, t, heading, station);
  if (minimum !== undefined) {
    const threshold = fallThreshold(minimum);
    const pose =
      r.status === "found"
        ? r.choice.pose
        : "span" in r
          ? r.span.midpoint.pose
          : null;
    const failure = pose && checkGrade(pose, threshold);
    if (failure) return { heading, status: failure };
  }
  if (limits === undefined) return r;
  if (r.status === "found") {
    const failed = margins(r.choice, limits).filter((x) => x.spare < -1e-8);
    return failed.length ? { heading, status: "stock", failed } : r;
  }
  if (!("span" in r)) return r;
  const x = restrictedSlide(r.span, limits);
  const reject: Probe = {
    heading,
    status: "stock",
    failed: margins(r.span.midpoint, limits).filter((x) => x.spare < -1e-8),
  };
  if (!x) return reject;
  const minOpen = r.span.minOpen && x.min === r.span.min,
    maxOpen = r.span.maxOpen && x.max === r.span.max;
  if (x.min === x.max && (minOpen || maxOpen)) return reject;
  const mid = threeCutsAt(s, t, heading, (x.min + x.max) / 2, limits, minimum);
  if (mid.status !== "found") return reject;
  return {
    ...r,
    span: { ...r.span, ...x, minOpen, maxOpen, midpoint: mid.choice },
  };
}

function unlimited(
  s: Session,
  t: Target,
  heading: number,
  station?: number,
): Probe {
  const p = s.pose;
  if (p.trap === null || p.tail === null)
    throw Error("Use a rigid trap and an outlet pipe.");
  if (!Number.isFinite(heading) || Math.abs(heading) > 180)
    throw Error("Use a heading from −180 to 180 degrees.");
  const u = t.axis.clone().normalize(),
    q = t.point.clone();
  q.z -= RISE;
  if (!Number.isFinite(q.lengthSq()) || !(u.lengthSq() > 0.99))
    throw Error("Use a finite XYZ and a nonzero direction.");
  if (fixedBy(s.locks, "trap")) {
    if (Math.abs(wrap(p.trap - heading)) > 1e-10)
      return { heading, status: "held" };
    heading = p.trap;
  }
  const h = frame(heading).i,
    d = h.dot(u),
    c = Math.cos(p.angle * RAD),
    f = leg(p.angle);
  const n = h.clone().cross(u),
    sn = n.length(),
    boundary = Math.cos(2 * p.angle * RAD);
  if (d < boundary - 1e-13) return { heading, status: "outside angle" };
  if (sn < 1e-10 || d <= boundary + 1e-13)
    return trade(s, t, heading, h, u, q, sn < 1e-10, station);
  if (station !== undefined)
    throw Error("Only parallel and tangent fits have a sliding station.");
  n.normalize();
  // v lies on both direction cones. The sign of q normal to (h,u)
  // picks one of the two intersections because D must be positive.
  const height = Math.sqrt((d - boundary) / (1 + d)),
    z = q.dot(n);
  const v = h
    .clone()
    .add(u)
    .multiplyScalar(c / (1 + d))
    .addScaledVector(n, z < 0 ? -height : height);
  const D = Math.abs(z) / height,
    gap = D - 2 * f;
  const r = q.addScaledVector(v, -D),
    w = n.cross(h);
  const L = r.dot(w) / sn,
    K = r.dot(h) - d * L;
  const lead = K - TRAP_FACE - f,
    tail = L - f;
  if (!(
    gap >= -1e-8 &&
    gap <= MAX_GAP + 1e-8 &&
    lead > 1e-10 &&
    lead <= 36 + 1e-8 &&
    tail > 1e-10 &&
    tail <= 36 + 1e-8
  ))
    return { heading, status: "length limits" };
  return verify(s, t, heading, v, lead, gap, tail);
}

export function threeCuts(
  s: Session,
  t: Target,
  step = 1,
  probes: number[] = [],
  limits?: CutLimits,
  minimum?: number,
) {
  if (
    !Number.isFinite(step) ||
    step < 0.1 ||
    step > 180 ||
    !Array.isArray(probes) ||
    probes.length > 3600
  )
    throw Error("Use a 0.1–180° step and up to 3600 probes.");
  const held = fixedBy(s.locks, "trap");
  const grid = held
    ? [s.pose.trap!]
    : Array.from({ length: Math.ceil(360 / step) }, (_, i) => -180 + i * step);
  const checks = grid.map((h) =>
    threeCutsAt(s, t, h, undefined, limits, minimum),
  );
  const counts: Record<string, number> = {};
  for (const r of checks) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return {
    fall: fallReport(t.axis, minimum),
    coverage: held ? "held heading" : "sampled headings only",
    step: held ? null : step,
    counts,
    choices: checks.flatMap((r) => (r.status === "found" ? [r.choice] : [])),
    trades: specialHeadings(s, t)
      .map((h) => threeCutsAt(s, t, h, undefined, limits, minimum))
      .filter((r) => "span" in r),
    probes: probes.map((h) => threeCutsAt(s, t, h, undefined, limits, minimum)),
  };
}
export function useThreeCuts(
  s: Session,
  t: Target,
  heading: number,
  pin?: Part,
  station?: number,
  limits?: CutLimits,
  minimum?: number,
) {
  const r = threeCutsAt(s, t, heading, station, limits, minimum);
  if (r.status !== "found")
    throw Error("No verified placement at this heading (" + r.status + ").");
  return adopt(s, r.choice.pose, pin);
}
