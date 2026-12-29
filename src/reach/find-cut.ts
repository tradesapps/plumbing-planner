import {
  fixedBy,
  frame,
  leg,
  LINK,
  MAX_GAP,
  RAD,
  RISE,
  TRAP_FACE,
  wrap,
  type Target,
} from "./model";
import type { Session } from "./session";
import { replayAt } from "./align-cut";
import type { Choice } from "./compare";
import { roots } from "./polynomial";

function sum(a: number[], b: number[], scale = 1) {
  return Array.from(
    { length: Math.max(a.length, b.length) },
    (_, i) => (a[i] ?? 0) + scale * (b[i] ?? 0),
  );
}
function product(a: number[], b: number[]) {
  const out = Array(a.length + b.length - 1).fill(0) as number[];
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}

// In a frame with +X along the horizontal component of u, express the
// target seen from the first elbow center as H = q - K h = D v + L u.
// Its transverse components in (-uz,0,ux) and Y have length D sin(a).
// Their dot product with h is D cos(a) (1 - h·u). Square to eliminate D.
// Use two bounded half-angle charts, so neither has a pole at the seam.
function candidates(
  q: Target["point"],
  u: Target["axis"],
  K: number,
  a: number,
) {
  const p = Math.hypot(u.x, u.y),
    z = u.z;
  const phi = Math.atan2(u.y, u.x);
  const x = q.x * Math.cos(phi) + q.y * Math.sin(phi);
  const y = q.y * Math.cos(phi) - q.x * Math.sin(phi);
  const n = p * q.z - z * x;
  const angles: number[] = [];
  const den = [1, 0, 1];
  for (const sign of [1, -1]) {
    const co = [sign, 0, -sign],
      si = [0, 2 * sign];
    const hn = sum([n, 0, n], co, K * z),
      hy = sum([y, 0, y], si, -K);
    const dot = sum(product(hy, si), product(hn, co), -z);
    const mag2 = sum(product(hn, hn), product(hy, hy));
    const b = sum(den, co, -p);
    const poly = sum(
      product(dot, dot),
      product(mag2, product(b, b)),
      -1 / Math.tan(a) ** 2,
    );
    for (const t of roots(poly, -1, 1))
      angles.push(
        wrap((phi + 2 * Math.atan(t)) / RAD + (sign === 1 ? 0 : 180)),
      );
  }
  return angles;
}

export function findCut(s: Session, target: Target) {
  const { pose: p, locks } = s;
  if (p.trap === null) throw Error("Add a trap first.");
  const u = target.axis.clone().normalize(),
    q = target.point.clone();
  q.z -= RISE;
  if (
    !Number.isFinite(q.lengthSq()) ||
    !Number.isFinite(u.lengthSq()) ||
    u.lengthSq() < 0.99
  )
    throw Error("Enter XYZ and a nonzero outlet direction.");
  const a = p.angle * RAD,
    f = leg(p.angle),
    K = TRAP_FACE + (p.lead ?? LINK) + f;
  const held = fixedBy(locks, "trap");
  const headings = held ? [p.trap] : candidates(q, u, K, a);
  const choices: Choice[] = [];
  for (const trap of headings) {
    const h = q.clone().addScaledVector(frame(trap).i, -K);
    const D = h.clone().cross(u).length() / Math.sin(a);
    const L = h.dot(u) - D * Math.cos(a);
    if (
      D < 2 * f - 1e-9 ||
      D > 2 * f + MAX_GAP + 1e-9 ||
      L < f + 0.25 - 1e-9 ||
      L > f + 36 + 1e-9
    )
      continue;
    const gap = fixedBy(locks, "pipe")
      ? p.gap
      : Math.min(MAX_GAP, Math.max(0, D - 2 * f));
    const tail =
      locks.tail === "free" ? Math.min(36, Math.max(0.25, L - f)) : p.tail;
    if (tail === null) continue;
    const fit = replayAt(s, target, trap, gap, tail);
    if (!fit) continue;
    const prev = choices.findIndex(
      (c) => Math.abs(wrap(c.pose.trap! - trap)) < 1e-6,
    );
    if (prev < 0) choices.push(fit);
    else if (choices[prev].error > fit.error) choices[prev] = fit;
  }
  // Keep the full set. Prefer working space, then use heading for ties.
  choices.sort((a, b) => b.margin - a.margin || a.pose.trap! - b.pose.trap!);
  return {
    choices,
    coverage: held ? "held" : "numerical",
    reason: choices.length
      ? ""
      : held
        ? "No verified alignment with the held parts."
        : "No matching cut recovered. Numerical coverage unresolved.",
  };
}
export function compareStock(s: Session, target: Target, stock?: number) {
  if (stock !== undefined && (!Number.isFinite(stock) || stock <= 0))
    throw Error("Enter a positive stock length or leave it blank.");
  const report = findCut(s, target);
  return {
    ...report,
    stock,
    choices: report.choices.map((c) => ({
      ...c,
      remaining: stock === undefined ? undefined : stockDifference(c, stock),
    })),
  };
}
export function stockDifference(fit: Choice, stock: number) {
  if (!Number.isFinite(stock) || stock <= 0)
    throw Error("Enter a positive stock length.");
  return stock - fit.connectorCut;
}
