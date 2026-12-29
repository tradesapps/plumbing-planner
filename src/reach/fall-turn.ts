import { build, fixedBy, RAD, type Pose } from "./model";
import type { Session } from "./session";
import type { Span } from "./segment";

const eps = 1e-12;
const grade = ({ x, y, z }: { x: number; y: number; z: number }) => {
  const h = Math.hypot(x, y);
  return h < eps ? null : Math.abs(z) < eps ? 0 : (-12 * z) / h;
};
function spans(p: Pose, threshold: number): Span[] {
  // A rigid rotation about the connector. Recover vertical component
  // z(t) = center + a cos t + b sin t from three cardinal poses.
  const z = (turn: number) => build({ ...p, turn }).axis.z;
  const zero = z(0),
    opposite = z(180);
  const center = (zero + opposite) / 2,
    a = (zero - opposite) / 2,
    b = z(90) - center;
  const amplitude = Math.hypot(a, b);
  if (center + amplitude <= threshold + eps) return [[-180, 180]];
  if (center - amplitude > threshold + eps || amplitude === 0) return [];
  const middle = Math.atan2(-b, -a) / RAD;
  const half =
    Math.acos(Math.min(1, Math.max(-1, (center - threshold) / amplitude))) /
    RAD;
  const result: Span[] = [];
  for (const shift of [-360, 0, 360]) {
    const lo = Math.max(-180, middle + shift - half),
      hi = Math.min(180, middle + shift + half);
    if (lo <= hi) result.push([lo, hi]);
  }
  return result;
}

export function fallTurns(s: Session, minimum = 0.25) {
  if (!Number.isFinite(minimum) || minimum < 0)
    throw Error("Enter a nonnegative fall in inches per foot.");
  const threshold = -minimum / Math.hypot(12, minimum);
  const { v, axis } = build(s.pose);
  const held = fixedBy(s.locks, "last");
  const connectorOK = v.z <= threshold + eps;
  const exitOK = axis.z <= threshold + eps;
  const intervals: Span[] = !connectorOK
    ? []
    : held
      ? exitOK
        ? [[s.pose.turn, s.pose.turn]]
        : []
      : spans(s.pose, threshold);
  return {
    minimum,
    connector: grade(v),
    exit: grade(axis),
    connectorOK,
    exitOK,
    held,
    intervals,
    hasTail: s.pose.tail !== null,
    totalDegrees: intervals.reduce((sum, [a, b]) => sum + b - a, 0),
  };
}
export function tryFall(s: Session, minimum: number, turn: number) {
  if (!Number.isFinite(turn) || Math.abs(turn) > 180)
    throw Error("Use a roll from −180° to 180°.");
  const report = fallTurns(s, minimum);
  if (report.held && turn !== s.pose.turn)
    throw Error("The second elbow is held.");
  const pose = { ...s.pose, turn };
  const check = fallTurns({ ...s, pose }, minimum);
  if (!check.connectorOK || !check.exitOK)
    throw Error("This angle misses the requested fall.");
  return { pose, exit: check.exit, point: build(pose).point.toArray() };
}
