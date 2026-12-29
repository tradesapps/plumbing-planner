import {
  DEPTH,
  fixedBy,
  frame,
  leg,
  MAX_GAP,
  RAD,
  RISE,
  TRAP_FACE,
  wrap,
  type Target,
} from "./model";
import type { Session } from "./session";
import { alignCut, replayAt } from "./align-cut";
import type { Choice } from "./compare";
import { roots, product, sum } from "./polynomial";

// q = K h + D v + L u, where D is fixed and h·v = v·u = cos(a).
// For d = h·u, v's component in the plane is cos(a)(h+u)/(1+d).
// Project onto h×u and square. The free lengths K,L disappear:
// (h·(u×q))² = D² (1-d) (d-cos(2a)).
function stockHeadings(
  q: Target["point"],
  u: Target["axis"],
  D: number,
  limit: number,
) {
  const rho = Math.hypot(u.x, u.y),
    phi = Math.atan2(u.y, u.x);
  const cross = u.clone().cross(q);
  const x = cross.x * Math.cos(phi) + cross.y * Math.sin(phi);
  const y = cross.y * Math.cos(phi) - cross.x * Math.sin(phi);
  const list: number[] = [];
  if (Math.abs(u.z) < 1e-10) list.push(wrap(phi / RAD));
  for (const sign of [1, -1]) {
    const n = [sign * x, 2 * sign * y, -sign * x];
    const d = sign * rho;
    const left = [1 - d, 0, 1 + d],
      right = [d - limit, 0, -d - limit];
    const poly = sum(product(n, n), product(left, right), -D * D);
    for (const t of roots(poly, -1, 1))
      list.push(wrap((phi + 2 * Math.atan(t)) / RAD + (sign === 1 ? 0 : 180)));
  }
  return list;
}

function atHeading(
  s: Session,
  t: Target,
  trap: number,
  gap: number,
  station?: number,
) {
  const q = t.point.clone();
  q.z -= RISE;
  const u = t.axis.clone().normalize(),
    h = frame(trap).i;
  const f = leg(s.pose.angle),
    D = 2 * f + gap,
    c = Math.cos(s.pose.angle * RAD);
  const normal = h.clone().cross(u),
    den = normal.lengthSq(),
    d = h.dot(u);
  const limit = s.pose.angle === 45 ? 0 : Math.SQRT1_2;
  if (d < limit - 1e-10) return;
  let lead: number, tail: number, interval: Choice["interval"];
  if (den <= 1e-20) {
    // Parallel axes can slide. Trade exactly one inch of outlet for one inch of link.
    const total = q.dot(h) - TRAP_FACE - 2 * f - D * c;
    const lo = Math.max(0.25, total - 36),
      hi = Math.min(36, total - 0.25);
    if (hi < lo - 1e-9) return;
    interval = [lo, Math.max(lo, hi)];
    lead = station ?? total / 2;
    if (lead < lo - 1e-9 || lead > hi + 1e-9) return;
    tail = total - lead;
  } else {
    const projected = (D * c) / (1 + d);
    lead = q.clone().cross(u).dot(normal) / den - projected - TRAP_FACE - f;
    tail = h.clone().cross(q).dot(normal) / den - projected - f;
    if (station !== undefined && Math.abs(lead - station) > 1e-8) return;
  }
  if (
    ![lead, tail].every(
      (x) => Number.isFinite(x) && x >= 0.25 - 1e-9 && x <= 36 + 1e-9,
    )
  )
    return;
  const bound = (x: number) => Math.min(36, Math.max(0.25, x));
  const fit = replayAt(s, t, trap, gap, bound(tail), bound(lead));
  if (fit) return { ...fit, interval };
}

export function moveLink(
  s: Session,
  t: Target,
  choice: Choice,
  station?: number,
) {
  const fail = {
    angle: choice.angle,
    reason: "Choose a link exposure within the listed range.",
  };
  if (station !== undefined && !Number.isFinite(station)) return fail;
  if (fixedBy(s.locks, "lead") || choice.pose.trap === null || !choice.interval)
    return fail;
  return atHeading(s, t, choice.pose.trap, choice.pose.gap, station) ?? fail;
}

export function fitStock(s: Session, t: Target, cut: number) {
  const { pose: p, locks } = s;
  if (p.trap === null) throw Error("Add a trap first.");
  if (!Number.isFinite(cut) || cut < 2 * DEPTH || cut > 2 * DEPTH + MAX_GAP)
    throw Error("Enter a connector cut from 1.5 to 13.5 in.");
  if (fixedBy(locks, "lead"))
    return { ...alignCut(s, t, cut), coverage: "held" };
  const q = t.point.clone();
  q.z -= RISE;
  const u = t.axis.clone().normalize();
  if (
    !Number.isFinite(q.lengthSq()) ||
    !Number.isFinite(u.lengthSq()) ||
    u.lengthSq() < 0.99
  )
    throw Error("Enter XYZ and a nonzero outlet direction.");
  const gap = cut - 2 * DEPTH,
    D = gap + 2 * leg(p.angle);
  const held = fixedBy(locks, "trap");
  const headings = held
    ? [p.trap]
    : stockHeadings(q, u, D, p.angle === 45 ? 0 : Math.SQRT1_2);
  const choices: Choice[] = [];
  for (const trap of headings) {
    const fit = atHeading(s, t, trap, gap);
    if (!fit) continue;
    const prev = choices.findIndex(
      (c) => Math.abs(wrap(c.pose.trap! - trap)) < 1e-6,
    );
    if (prev < 0) choices.push(fit);
    else if (
      !choices[prev].interval &&
      (fit.interval || choices[prev].error > fit.error)
    )
      choices[prev] = fit;
  }
  choices.sort((a, b) => b.margin - a.margin || a.pose.trap! - b.pose.trap!);
  return {
    choices,
    coverage: held ? "held" : "numerical",
    reason: choices.length
      ? ""
      : held
        ? "No verified placement at the held heading."
        : "No placement recovered with this connector. Numerical coverage unresolved.",
  };
}
