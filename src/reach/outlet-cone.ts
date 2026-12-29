import { circleWindow } from "./aim";
import { intersect, seam } from "./fall-band";
import { Vector3 } from "three";
import { build, DEPTH, fixedBy, leg, RAD, wrap } from "./model";
import { fallTurns } from "./fall-turn";
import type { Session } from "./session";
import type { Span } from "./segment";

export type OutletRange = {
  minCut: number;
  maxCut: number;
  minimumFall?: number;
  axis?: number[];
  degrees?: number;
};
export function goalAxis(r: OutletRange) {
  if (r.axis === undefined && r.degrees === undefined) return;
  if (
    !Array.isArray(r.axis) ||
    r.axis.length !== 3 ||
    !r.axis.every(Number.isFinite) ||
    !Number.isFinite(r.degrees) ||
    r.degrees! < 0 ||
    r.degrees! > 180
  )
    throw Error("Supply a direction and 0–180° allowance together.");
  const axis = new Vector3(...r.axis).normalize();
  if (!Number.isFinite(axis.lengthSq()) || axis.lengthSq() < 0.99)
    throw Error("Use a nonzero direction.");
  return axis;
}
export function axisError(actual: number[], r: OutletRange) {
  const target = goalAxis(r);
  if (!target) return null;
  const v = new Vector3(...actual);
  return Math.atan2(target.clone().cross(v).length(), target.dot(v)) / RAD;
}
export function coneDomain(s: Session, r: OutletRange) {
  const p = s.pose;
  if (p.tail === null) throw Error("Add an outlet pipe first.");
  if (
    !r ||
    !Number.isFinite(r.minCut) ||
    !Number.isFinite(r.maxCut) ||
    r.minCut <= DEPTH ||
    r.minCut > r.maxCut ||
    r.maxCut > 36 + DEPTH
  )
    throw Error("Use ordered outlet cuts above 0.75″ and at most 36.75″.");
  const held = fixedBy(s.locks, "last") ?? null,
    fixedCut = !!fixedBy(s.locks, "tail");
  const grade =
    r.minimumFall === undefined ? null : fallTurns(s, r.minimumFall);
  const gradeTurns: Span[] = grade
    ? grade.intervals
    : held
      ? [[p.turn, p.turn]]
      : [[-180, 180]];
  const axis = goalAxis(r);
  const arcs = axis
    ? seam(
        circleWindow(
          (turn) => build({ ...p, turn }).axis,
          axis,
          2 * Math.sin((r.degrees! * RAD) / 2),
        )?.spans ?? [],
      )
    : undefined;
  const turns = arcs ? intersect(gradeTurns, arcs) : gradeTurns;
  const current = p.tail + DEPTH;
  const failure =
    fixedCut && (current < r.minCut || current > r.maxCut)
      ? "held cut outside stock"
      : !gradeTurns.length
        ? !grade?.connectorOK
          ? "connector fall"
          : "outlet fall"
        : !turns.length
          ? !arcs?.length
            ? "direction"
            : held
              ? "held turn conflicts with direction"
              : "direction conflicts with fall"
          : null;
  const minCut = fixedCut ? current : r.minCut,
    maxCut = fixedCut ? current : r.maxCut;
  return { held, fixedCut, minCut, maxCut, turns, failure };
}
export function coneProjection(s: Session, point: number[]) {
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    !point.every(Number.isFinite)
  )
    throw Error("Enter a finite XYZ point.");
  const p = s.pose,
    q = new Vector3(...point).sub(build(p).last);
  const dot = (turn: number) => q.dot(build({ ...p, turn }).axis);
  const zero = dot(0),
    opposite = dot(180),
    center = (zero + opposite) / 2;
  const a = (zero - opposite) / 2,
    b = dot(90) - center;
  const amplitude = Math.hypot(a, b),
    peak = Math.atan2(b, a) / RAD;
  if (!Number.isFinite(q.lengthSq()))
    throw Error("Point outside numerical range.");
  return { dot, center, amplitude, peak, q };
}
export function nearestOutlet(s: Session, point: number[], r: OutletRange) {
  const domain = coneDomain(s, r);
  const { dot, peak, amplitude, q } = coneProjection(s, point);
  if (domain.failure) return { domain, fit: null };
  const p = s.pose,
    offset = leg(p.angle) - DEPTH;
  // For every admissible center-to-tip distance L > 0, squared miss
  // = |q|² + L² - 2 L dot(turn). The best turn is independent of L.
  const flat = amplitude <= 1e-13 * Math.max(1, q.length());
  const peakAllowed = domain.turns.some(([a, b]) => a <= peak && peak <= b);
  const choices =
    !flat && peakAllowed
      ? [peak]
      : domain.turns.flatMap(([a, b]) => [
          a,
          b,
          ...(flat && p.turn >= a && p.turn <= b ? [p.turn] : []),
        ]);
  const best = Math.max(...choices.map(dot));
  const optimal = choices
    .filter(
      (t) =>
        flat || best - dot(t) <= 16 * Number.EPSILON * Math.max(1, q.length()),
    )
    .sort((a, b) => Math.abs(wrap(a - p.turn)) - Math.abs(wrap(b - p.turn)));
  const turn = optimal[0];
  const tied =
    flat && domain.turns.some(([a, b]) => a < b)
      ? "all allowed"
      : optimal.some((t) => Math.abs(wrap(t - turn)) > 1e-7)
        ? "multiple"
        : "unique";
  const cut = Math.min(
    domain.maxCut,
    Math.max(domain.minCut, dot(turn) - offset),
  );
  const pose = { ...p, turn, tail: domain.fixedCut ? p.tail! : cut - DEPTH };
  const m = build(pose),
    delta = m.point.clone().sub(new Vector3(...point));
  return {
    domain,
    fit: {
      pose,
      cut,
      tied,
      point: m.point.toArray(),
      axis: m.axis.toArray(),
      delta: delta.toArray(),
      miss: delta.length(),
    },
  };
}
