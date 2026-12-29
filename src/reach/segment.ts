import { Vector3 as V } from "three";
import type { Session } from "./session";
import { build, fixedBy, leg, MAX_GAP, RAD } from "./model";
import { land } from "./land";

export type Span = [number, number];
export type Segment = {
  start: number[];
  end: number[];
  length: number;
  spans: Span[];
  unresolved: boolean;
};
const eps = 1e-8;
export function position(line: Segment, x: number) {
  if (!Number.isFinite(x) || x < 0 || x > line.length)
    throw Error("Station outside this segment.");
  return new V(...line.start)
    .lerp(new V(...line.end), x / line.length)
    .toArray();
}
export function segment(s: Session, start: number[], end: number[]): Segment {
  for (const p of [start, end])
    if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))
      throw Error("Enter two finite XYZ points.");
  const origin = new V(...start),
    d = new V(...end).sub(origin),
    length = d.length();
  if (!(length > eps && length <= 1000))
    throw Error("Choose a nonzero segment up to 1000 inches.");
  d.normalize();
  const spans: Span[] = [];
  const result = { start, end, length, spans, unresolved: false as boolean };
  const m = build(s.pose),
    f = leg(s.pose.angle),
    angle = s.pose.angle * RAD;
  const h = origin.clone().sub(m.first),
    v = m.v;
  const z = h.dot(v),
    dz = d.dot(v);
  const w = h.addScaledVector(v, -z),
    dw = d.clone().addScaledVector(v, -dz);
  const stations = [0, length];
  const add = (x: number) => {
    if (x >= -eps && x <= length + eps)
      stations.push(Math.max(0, Math.min(x, length)));
  };
  // Crossings of |w+x dw| = r + x dr. Squaring also introduces
  // the reflected cone. Replay of both intervals and roots filters it.
  function crossings(r: number, dr: number) {
    const a = dw.lengthSq() - dr * dr,
      b = 2 * (dw.dot(w) - dr * r),
      c = w.lengthSq() - r * r;
    if (Math.abs(a) < 1e-15) {
      if (Math.abs(b) > 1e-13) add(-c / b);
      return;
    }
    const det = b * b - 4 * a * c;
    const tol =
      64 *
      Number.EPSILON *
      (b * b + 4 * Math.abs(a) * (w.lengthSq() + r * r) + 1);
    if (det < -tol) return;
    if (Math.abs(det) <= tol) {
      add(-b / (2 * a));
      result.unresolved = true;
      if (det <= 0) return;
    }
    const q = -0.5 * (b + Math.sign(b || 1) * Math.sqrt(det));
    add(q / a);
    if (q !== 0) add(c / q);
  }
  let pointsOnly = false;
  if (fixedBy(s.locks, "last")) {
    // Both bend centers and the last ray are fixed. Intersect lines.
    const a = m.axis;
    const u = origin.clone().sub(m.face),
      t = u.dot(a),
      dt = d.dot(a);
    const offset = u.addScaledVector(a, -t),
      delta = d.clone().addScaledVector(a, -dt);
    if (delta.lengthSq() > 1e-24) {
      add(-offset.dot(delta) / delta.lengthSq());
      pointsOnly = true;
    } else if (offset.length() > eps) return result;
    else if (s.locks.tail !== "free") {
      add((s.pose.tail! - t) / dt);
      pointsOnly = true;
    } else {
      add((0.25 - t) / dt);
      add((36 - t) / dt);
    }
  } else {
    for (const exposed of [0.25, 36])
      crossings((f + exposed) * Math.sin(angle), 0);
    const tan = Math.tan(angle);
    const pinned = !!fixedBy(s.locks, "pipe");
    for (const gap of pinned ? [s.pose.gap] : [0, MAX_GAP]) {
      const r = (z - 2 * f - gap) * tan,
        dr = dz * tan;
      crossings(r, dr);
      if (pinned) {
        // Only an entire generator can supply a continuous pinned-gap fit.
        pointsOnly =
          Math.abs(dw.lengthSq() - dr * dr) > 1e-13 ||
          Math.abs(dw.dot(w) - dr * r) > 1e-11 ||
          Math.abs(w.lengthSq() - r * r) > 1e-10;
        if (Math.abs(dr) > 1e-14) add(-r / dr);
      }
    }
  }
  const sorted = [...new Set(stations)].sort((a, b) => a - b);
  const fits = (x: number) => !!land(s, position(result, x)).fit;
  function append(lo: number, hi: number) {
    const last = spans.at(-1);
    if (last && last[1] === lo) last[1] = hi;
    else spans.push([lo, hi]);
  }
  const accepted = sorted.map(fits);
  sorted.forEach((x, j) => {
    if (accepted[j]) append(x, x);
    if (pointsOnly || j === 0) return;
    const lo = sorted[j - 1];
    if (!fits((lo + x) / 2)) return;
    if (!accepted[j - 1] || !accepted[j]) {
      result.unresolved = true;
      return;
    }
    spans.pop();
    append(lo, x);
  });
  return result;
}
