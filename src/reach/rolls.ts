import { Vector3 as V } from "three";
import { DEPTH, build, fixedBy, frame, leg, MAX_GAP, RAD, wrap } from "./model";
import { land } from "./land";
import type { Session } from "./session";
import type { Span } from "./segment";

export function atRoll(
  s: Session,
  point: number[],
  roll: number,
  cut?: number,
) {
  if (!Number.isFinite(roll) || Math.abs(roll) > 180)
    throw Error("Choose a roll from −180° to 180°.");
  if (fixedBy(s.locks, "first") && s.pose.roll !== roll)
    throw Error("First elbow held.");
  const candidate = { ...s, pose: { ...s.pose, roll } };
  const result = land(candidate, point);
  if (cut === undefined || !result.fit) return result;
  if (
    !Number.isFinite(cut) ||
    Math.abs(result.fit.connectorCut - cut) > 1e-8 ||
    cut < 2 * DEPTH ||
    cut > MAX_GAP + 2 * DEPTH
  )
    return { reason: "Connector cut does not match this roll." } as const;
  if (fixedBy(s.locks, "pipe")) return result;
  // Carry the requested length exactly. This trial constraint is never
  // written to the session's actual locks.
  return land(
    {
      pose: { ...candidate.pose, gap: cut - 2 * DEPTH },
      locks: { ...s.locks, pipe: "pin" },
      version: 4,
    },
    point,
  );
}
function freeArcs(s: Session, point: number[]) {
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    !point.every(Number.isFinite)
  )
    throw Error("Enter a finite XYZ point.");
  const p = s.pose;
  const spans: Span[] = [];
  const result = { point, spans, unresolved: false as boolean };
  const matches = (x: number) => !!atRoll(s, point, x).fit;
  if (fixedBy(s.locks, "first")) {
    if (matches(p.roll)) spans.push([p.roll, p.roll]);
    return result;
  }
  const h = new V(...point).sub(build(p).first),
    R = h.length();
  const f = leg(p.angle),
    a = p.angle * RAD,
    k = Math.sin(a);
  if (!Number.isFinite(R))
    throw Error("Point distance outside numerical limits.");
  if (R < 2 * f) return result;
  // Triangle with included turn a. Its two legs are R sin(a-theta)/sin a
  // and R sin(theta)/sin a. Both increase monotonically in their own angle.
  const asin = (x: number) => Math.asin(Math.min(1, (x * k) / R));
  const low = Math.max(asin(f + 0.25), a - asin(2 * f + MAX_GAP));
  const high = Math.min(asin(f + 36), a - asin(2 * f));
  if (low > high + 1e-13) return result;
  const { i, zero, side } = frame(p.trap, p.lead);
  const shift = h.dot(i) * Math.cos(a);
  const u = h.dot(zero),
    w = h.dot(side),
    amp = Math.hypot(u, w) * k;
  if (amp < 1e-12) {
    if (matches(0) && matches(90) && matches(-90) && matches(180))
      spans.push([-180, 180]);
    if (amp > 0) result.unresolved = true;
    return result;
  }
  // R cos(theta) = shift + amp cos(roll - phase).
  const phase = Math.atan2(w, u) / RAD;
  const lo = (R * Math.cos(high) - shift) / amp,
    hi = (R * Math.cos(low) - shift) / amp;
  if (lo > 1 + 1e-11 || hi < -1 - 1e-11) return result;
  const acos = (x: number) => Math.acos(Math.min(1, Math.max(-1, x))) / RAD;
  const inner = acos(hi),
    outer = acos(lo);
  const points = [
    -180,
    180,
    ...[inner, -inner, outer, -outer].map((d) => wrap(phase + d)),
  ];
  const sorted = [...new Set(points)].sort((x, y) => x - y);
  function append(l: number, r: number) {
    const last = spans.at(-1);
    if (last && last[1] === l) last[1] = r;
    else spans.push([l, r]);
  }
  const ok = sorted.map(matches);
  for (let j = 0; j < sorted.length; j++) {
    const x = sorted[j];
    if (ok[j]) append(x, x);
    if (j + 1 === sorted.length) break;
    const y = sorted[j + 1];
    if (matches((x + y) / 2)) {
      if (ok[j] && ok[j + 1]) append(x, y);
      else result.unresolved = true;
    }
  }
  return result;
}

// Cut grows with the connector projection. Its extrema are at arc
// endpoints or aligned/opposed with the local transverse target.
export function rollRanges(s: Session, point: number[], cut?: number) {
  if (cut !== undefined && !Number.isFinite(cut))
    throw Error("Enter a finite connector cut.");
  const free = freeArcs(s, point);
  const p = s.pose;
  const h = new V(...point).sub(build(p).first);
  const { i, zero, side } = frame(p.trap, p.lead);
  const x = h.dot(zero),
    y = h.dot(side),
    phase = Math.atan2(y, x) / RAD;
  const a = p.angle * RAD,
    k = Math.sin(a),
    c = Math.cos(a);
  const lengths: number[] = [];
  for (const [lo, hi] of free.spans) {
    for (const t of [lo, hi, phase, wrap(phase + 180)]) {
      if (t < lo || t > hi) continue;
      const fit = atRoll(s, point, t).fit;
      if (fit) lengths.push(fit.connectorCut);
    }
  }
  const limits: Span | undefined = lengths.length
    ? [Math.min(...lengths), Math.max(...lengths)]
    : undefined;
  const result = { ...free, limits, cut };
  if (cut === undefined || !limits) return result;
  result.spans = [];
  if (
    cut < limits[0] - 1e-8 ||
    cut > limits[1] + 1e-8 ||
    cut < 2 * DEPTH ||
    cut > MAX_GAP + 2 * DEPTH
  )
    return result;
  const add = (roll: number) => {
    if (atRoll(s, point, roll, cut).fit) result.spans.push([roll, roll]);
  };
  if (fixedBy(s.locks, "first")) add(p.roll);
  else {
    // R²=D²+L²+2DL cos(a). Only the positive L can be used.
    const D = cut + 2 * (leg(p.angle) - DEPTH);
    const L = Math.sqrt(Math.max(0, h.lengthSq() - (D * k) ** 2)) - D * c;
    const cosine = (D + L * c - h.dot(i) * c) / (k * Math.hypot(x, y));
    if (!Number.isFinite(cosine)) {
      result.unresolved = true;
      return result;
    }
    const delta = Math.acos(Math.max(-1, Math.min(1, cosine))) / RAD;
    add(wrap(phase - delta));
    if (delta > 1e-7 && 180 - delta > 1e-7) add(wrap(phase + delta));
    result.spans.sort(([a], [b]) => a - b);
  }
  if (!result.spans.length) result.unresolved = true;
  return result;
}
