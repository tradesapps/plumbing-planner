import { build, fixedBy, RAD, type Pose, type Target } from "./model";
import type { Session } from "./session";
import type { Span } from "./segment";

type Joint = "trap" | "roll" | "turn";
type Arc = { phase: number; limit: number };

// A rotating rigid suffix traces a circle. Recover its center and two
// perpendicular radius vectors from three cardinal poses. No angle grid.
function arc(
  a: Target["point"],
  b: Target["point"],
  c: Target["point"],
  goal: Target["point"],
  tolerance: number,
): Arc | undefined {
  const origin = a.clone().lerp(c, 0.5);
  const x = a.clone().sub(origin),
    y = b.clone().sub(origin),
    r = x.length();
  const w = goal.clone().sub(origin);
  if (r < 1e-12)
    return w.length() <= tolerance + 1e-11
      ? { phase: 0, limit: 180 }
      : undefined;
  const X = w.dot(x) / r,
    Y = w.dot(y) / r,
    projected = Math.hypot(X, Y);
  if (projected < 1e-12)
    return Math.hypot(w.length(), r) <= tolerance + 1e-11
      ? { phase: 0, limit: 180 }
      : undefined;
  const phase = Math.atan2(Y, X);
  const closest = origin
    .clone()
    .addScaledVector(x, Math.cos(phase))
    .addScaledVector(y, Math.sin(phase))
    .distanceTo(goal);
  if (closest > tolerance + 1e-11) return;
  // Squared residual above the minimum is 4 r projected sin²(delta/2).
  const sin2 = Math.max(
    0,
    ((tolerance - closest) * (tolerance + closest)) / (4 * r * projected),
  );
  return {
    phase: Math.abs(Math.abs(phase) - Math.PI) < 1e-13 ? -180 : phase / RAD,
    limit: (2 * Math.asin(Math.sqrt(Math.min(1, sin2)))) / RAD,
  };
}
function split({ phase, limit }: Arc): Span[] {
  if (limit === 180) return [[-180, 180]];
  const lo = phase - limit,
    hi = phase + limit;
  if (lo < -180)
    return [
      [-180, hi],
      [lo + 360, 180],
    ];
  if (hi > 180)
    return [
      [-180, hi - 360],
      [lo, 180],
    ];
  return [[lo, hi]];
}
// Surviving angles of a circle inside a ball. Keep phase for an
// independent first probe even if the arc spans the ±180° seam.
export function circleWindow(
  point: (roll: number) => Target["point"],
  goal: Target["point"],
  tolerance: number,
) {
  const a = arc(point(0), point(90), point(180), goal, tolerance);
  return a ? { phase: a.phase, spans: split(a) } : undefined;
}

export function residual(pose: Pose, t: Target) {
  const m = build(pose);
  return {
    pose,
    distance: m.point.distanceTo(t.point),
    degrees:
      Math.atan2(m.axis.clone().cross(t.axis).length(), m.axis.dot(t.axis)) /
      RAD,
  };
}
export type Aim = { joint: Joint; span: Span } & ReturnType<typeof residual>;
export function aim(s: Session, t: Target, position = 1 / 16, direction = 1) {
  if (
    !Number.isFinite(position) ||
    position < 0 ||
    !Number.isFinite(direction) ||
    direction < 0 ||
    direction > 180
  )
    throw Error("Choose valid roll limits.");
  const axis = t.axis.clone().normalize();
  if (
    !Number.isFinite(t.point.lengthSq()) ||
    !Number.isFinite(axis.lengthSq()) ||
    axis.lengthSq() < 0.99
  )
    throw Error("Supply a finite end and nonzero axis.");
  const choices: Aim[] = [];
  let overlap = false;
  const joints = [
    ["trap", "trap"],
    ["roll", "first"],
    ["turn", "last"],
  ] as const;
  for (const [joint, part] of joints) {
    if (s.pose[joint] === null || fixedBy(s.locks, part)) continue;
    const at = (angle: number) => ({ ...s.pose, [joint]: angle });
    const [a, b, c] = [0, 90, 180].map((v) => build(at(v)));
    const point = arc(a.point, b.point, c.point, t.point, position);
    const tilt = arc(
      a.axis,
      b.axis,
      c.axis,
      axis,
      2 * Math.sin((direction * RAD) / 2),
    );
    if (!point || !tilt) continue;
    for (const [p0, p1] of split(point))
      for (const [u0, u1] of split(tilt)) {
        const lo = Math.max(p0, u0),
          hi = Math.min(p1, u1);
        if (lo > hi + 1e-9) continue;
        overlap = true; // Retain even an arc too marginal for a replayable choice.
        const span: Span = [lo, Math.max(lo, hi)];
        const angles = [
          ...span,
          point.phase,
          tilt.phase,
          s.pose[joint]!,
        ].filter((x) => x >= span[0] && x <= span[1]);
        const best = angles
          .map((x) => residual(at(x), t))
          .filter(
            (r) =>
              r.distance <= position + 1e-9 && r.degrees <= direction + 1e-8,
          )
          .sort((r, s) =>
            Math.abs(r.distance - s.distance) < 1e-11
              ? r.degrees - s.degrees
              : r.distance - s.distance,
          )[0];
        if (best) choices.push({ joint, span, ...best });
      }
  }
  return { position, direction, choices, overlap };
}

export function chooseAim(
  s: Session,
  t: Target,
  r: ReturnType<typeof aim>,
  rank: number,
  angle?: number,
) {
  const c = r.choices[rank - 1];
  if (!Number.isInteger(rank) || !c)
    throw Error("Select a listed joint interval.");
  const x = angle ?? c.pose[c.joint]!;
  if (!Number.isFinite(x) || x < c.span[0] - 1e-9 || x > c.span[1] + 1e-9)
    throw Error("Choose an angle within the interval.");
  const result = residual({ ...s.pose, [c.joint]: x }, t);
  if (
    result.distance > r.position + 1e-9 ||
    result.degrees > r.direction + 1e-8
  )
    throw Error("Placement outside the entered limits.");
  return result;
}

// A whole-degree mark must actually belong to this connected interval.
export function wholeMark(c: Aim) {
  const lo = Math.ceil(c.span[0] - 1e-10),
    hi = Math.floor(c.span[1] + 1e-10);
  if (lo > hi) return;
  return Math.min(hi, Math.max(lo, Math.round(c.pose[c.joint]!)));
}
