import { Vector3 } from "three";
import { circleWindow } from "./aim";
import { intersect, seam } from "./fall-band";
import { build, DEPTH, leg, RAD } from "./model";
import {
  goalAxis,
  coneDomain,
  coneProjection,
  type OutletRange,
} from "./outlet-cone";
import type { Session } from "./session";

import { fallTurns } from "./fall-turn";

export type ConeQuery = OutletRange & {
  tolerance: number;
};
const eps = 1e-9;
export function coneWindows(s: Session, point: number[], r: ConeQuery) {
  const domain = coneDomain(s, r),
    { q } = coneProjection(s, point);
  const t = r.tolerance;
  if (!Number.isFinite(t) || t < 0)
    throw Error("Enter a nonnegative position allowance.");
  const offset = leg(s.pose.angle) - DEPTH;
  const low = domain.minCut + offset,
    high = domain.maxCut + offset;
  // q · u >= (|q|² - t² + L²) / (2L). The RHS is independent of roll.
  // Its minimum on [low,high] supplies one witness length for every feasible roll.
  const d = q.length();
  const L = Math.min(
    high,
    Math.max(low, d <= t ? 0 : Math.sqrt((d - t) * (d + t))),
  );
  const at = (turn: number) =>
    build({ ...s.pose, turn, tail: L - leg(s.pose.angle) });
  const pos = circleWindow((x) => at(x).point, new Vector3(...point), t);
  const position = seam(pos?.spans ?? []);
  const turns = domain.failure ? [] : intersect(domain.turns, position);
  const failure = domain.failure ?? (!turns.length ? "position" : null);
  return {
    turns,
    failure,
    commonCut: turns.length ? L - offset : null,
    domain,
  };
}
export function coneCuts(
  s: Session,
  point: number[],
  r: ConeQuery,
  turn: number,
  cut?: number,
) {
  const { turns, domain } = coneWindows(s, point, r);
  if (
    !Number.isFinite(turn) ||
    Math.abs(turn) > 180 ||
    !turns.some(([a, b]) => turn >= a - 1e-10 && turn <= b + 1e-10)
  )
    throw Error("Select a turn in the allowed intervals.");
  if (domain.held && turn !== s.pose.turn)
    throw Error("The last turn is held.");
  const { axis, last } = build({ ...s.pose, turn });
  const q = new Vector3(...point).sub(last),
    h = q.dot(axis);
  const distance = q.clone().addScaledVector(axis, -h).length();
  const t = r.tolerance;
  if (distance > t + eps) throw Error("The line misses the allowance.");
  const radius = Math.sqrt(Math.max(0, (t - distance) * (t + distance)));
  const center = h - leg(s.pose.angle) + DEPTH;
  const clamp = (n: number) =>
    Math.max(domain.minCut, Math.min(domain.maxCut, n));
  const min = clamp(center - radius),
    max = clamp(center + radius);
  const target = goalAxis(r);
  function evaluate(c: number) {
    if (!Number.isFinite(c) || c < min - eps || c > max + eps)
      throw Error("Choose a cut in the interval.");
    const used = Math.max(min, Math.min(max, c));
    const pose = {
      ...s.pose,
      turn,
      tail: domain.fixedCut ? s.pose.tail! : used - DEPTH,
    };
    const m = build(pose),
      delta = m.point.clone().sub(new Vector3(...point));
    const degrees = target
      ? Math.atan2(target.clone().cross(m.axis).length(), target.dot(m.axis)) /
        RAD
      : null;
    const grade =
      r.minimumFall === undefined
        ? undefined
        : fallTurns({ ...s, pose }, r.minimumFall);
    if (
      delta.length() > t + eps ||
      (degrees !== null && degrees > r.degrees! + eps) ||
      (grade && (!grade.connectorOK || !grade.exitOK))
    )
      throw Error("Outlet boundary failed forward verification.");
    return {
      pose,
      cut: used,
      point: m.point.toArray(),
      axis: m.axis.toArray(),
      miss: delta.length(),
      delta: delta.toArray(),
      degrees,
    };
  }
  return {
    min: evaluate(min),
    max: evaluate(max),
    fit: evaluate(cut ?? clamp(center)),
  };
}
