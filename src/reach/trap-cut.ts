import {
  build,
  type Pose,
  DEPTH,
  fixedBy,
  leg,
  LINK,
  MAX_GAP,
  RAD,
  RISE,
  TRAP_FACE,
  wrap,
} from "./model";
import { rollRanges, atRoll } from "./rolls";
import type { Session } from "./session";
import type { Span } from "./segment";

import { roots } from "./polynomial";

export function atTrapCut(
  s: Session,
  point: number[],
  cut: number,
  heading: number,
) {
  if (!Number.isFinite(cut)) throw Error("Enter a full connector cut.");
  if (s.pose.trap === null) throw Error("Add a trap first.");
  if (!Number.isFinite(heading) || Math.abs(heading) > 180)
    throw Error("Enter a trap heading in ±180°.");
  if (fixedBy(s.locks, "trap") && heading !== s.pose.trap)
    throw Error("Trap heading held.");
  const trial = { ...s, pose: { ...s.pose, trap: heading } };
  const range = rollRanges(trial, point, cut);
  return range.spans
    .map(([x]) => atRoll(trial, point, x, cut))
    .filter((r) => !!r.fit);
}

export function trapCut(s: Session, point: number[], cut: number) {
  const p = s.pose;
  if (p.trap === null) throw Error("Add a trap first.");
  if (!Number.isFinite(cut) || cut < 2 * DEPTH || cut > MAX_GAP + 2 * DEPTH)
    throw Error("Choose a connector cut from 1.5 to 13.5 inches.");
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    !point.every(Number.isFinite)
  )
    throw Error("Enter a finite XYZ point.");
  const spans: Span[] = [];
  const report = {
    point,
    cut,
    spans,
    coverage: "numerical" as "numerical" | "held",
    unresolved: false as boolean,
  };
  const check = (yaw: number) => !!atTrapCut(s, point, cut, yaw).length;
  if (fixedBy(s.locks, "trap")) {
    report.coverage = "held";
    if (check(p.trap)) spans.push([p.trap, p.trap]);
    return report;
  }
  const f = leg(p.angle),
    D = cut + 2 * (f - DEPTH),
    c = Math.cos(p.angle * RAD),
    k = Math.sin(p.angle * RAD);
  const K = TRAP_FACE + (p.lead ?? LINK) + f;
  const rho = Math.hypot(point[0], point[1]),
    B = rho * rho + (point[2] - RISE) ** 2;
  if (!Number.isFinite(B))
    throw Error("Point distance outside numerical limits.");
  if (rho < 1e-10) {
    if (check(0)) spans.push([-180, 180]);
    report.unresolved = true;
    return report;
  }
  // x = target dot trap direction. First bend center is K along this
  // direction plus RISE in Z. R² = B+K²-2Kx = D²+L²+2cDL.
  const length = (x: number) =>
    Math.sqrt(Math.max(0, B + K * K - 2 * K * x - (k * D) ** 2)) - D * c;
  const lo = Math.max(f + 0.25, length(rho)),
    hi = Math.min(f + 36, length(-rho));
  if (lo > hi + 1e-10) return report;
  const x0 = (B + K * K - D * D) / (2 * K),
    x1 = (-c * D) / K,
    x2 = -1 / (2 * K);
  const projection = (L: number) => x0 + L * (x1 + x2 * L);
  // For some first roll to exist, |D+cL-c(x-K)| <= k sqrt(B-x²).
  // Expand this as (x-cT)²+k²(T²-B) <= 0 with T=D+cL+cK.
  const T = D + c * K,
    A = x0 - c * T,
    M = x1 - c * c;
  const coefficients = [
    A * A + k * k * (T * T - B),
    2 * A * M + 2 * k * k * T * c,
    M * M + 2 * A * x2 + k * k * c * c,
    2 * M * x2,
    x2 * x2,
  ];
  const phase = Math.atan2(point[1], point[0]) / RAD;
  const events = [-180, 180, wrap(phase), wrap(phase + 180)];
  for (const L of [lo, hi, ...roots(coefficients, lo, hi)]) {
    const delta =
      Math.acos(Math.max(-1, Math.min(1, projection(L) / rho))) / RAD;
    events.push(wrap(phase - delta), wrap(phase + delta));
  }
  const angles = [...new Set(events)].sort((x, y) => x - y);
  const ok = angles.map(check);
  function append(a: number, b: number) {
    const last = spans.at(-1);
    if (last && last[1] === a) last[1] = b;
    else spans.push([a, b]);
  }
  for (let j = 0; j < angles.length; j++) {
    const a = angles[j],
      b = angles[j + 1];
    if (ok[j]) append(a, a);
    if (b === undefined || !check((a + b) / 2)) continue;
    if (ok[j] && ok[j + 1]) append(a, b);
    else report.unresolved = true;
  }
  return report;
}

// Compare two independently replayed poses in one frame. Center distance is
// a displacement between alternatives, never a gap between installed parts.
export function separation(a: Pose, b: Pose) {
  const m = build(a),
    n = build(b);
  return {
    centers: m.last.distanceTo(n.last),
    degrees:
      Math.atan2(m.axis.clone().cross(n.axis).length(), m.axis.dot(n.axis)) /
      RAD,
  };
}
