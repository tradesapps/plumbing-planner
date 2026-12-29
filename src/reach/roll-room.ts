import { Vector3 } from "three";
import { build, fixedBy, RAD, type Part } from "./model";
import type { Session } from "./session";

// Tilt one dry joint only. Every downstream point rotates about the
// joint line, and every downstream direction about a parallel axis through 0.
function halfRange(chord: number, radius: number) {
  if (radius < 1e-12 || chord >= 2 * radius) return 180;
  return (2 * Math.asin(chord / (2 * radius))) / RAD;
}
export function rollRoom(s: Session, position = 1 / 16, direction = 1) {
  if (
    !Number.isFinite(position) ||
    position < 0 ||
    !Number.isFinite(direction) ||
    direction < 0 ||
    direction > 180
  )
    throw Error(
      "Enter a nonnegative distance and an axis limit from 0° to 180°.",
    );
  const m = build(s.pose);
  const axisChord = 2 * Math.sin((direction * RAD) / 2);
  const motions = (
    part: Part,
    label: string,
    angle: number,
    pivot: Vector3,
    axis: Vector3,
  ) => {
    const holder = fixedBy(s.locks, part);
    if (holder) return { part, label, angle, holder, state: s.locks[holder] };
    const radius = m.point.clone().sub(pivot).cross(axis).length();
    const axisRadius = m.axis.clone().cross(axis).length();
    const pointLimit = halfRange(position, radius),
      axisLimit = halfRange(axisChord, axisRadius);
    const range = Math.min(pointLimit, axisLimit);
    const binding =
      range === 180
        ? "full turn"
        : Math.abs(pointLimit - axisLimit) < 1e-10
          ? "both"
          : pointLimit < axisLimit
            ? "position"
            : "direction";
    return {
      part,
      label,
      angle,
      range,
      binding,
      pointLimit,
      axisLimit,
      oneDegree: {
        distance: 2 * radius * Math.sin(RAD / 2),
        degrees: (2 * Math.asin(axisRadius * Math.sin(RAD / 2))) / RAD,
      },
    };
  };
  const joints = [
    ...(s.pose.trap === null
      ? []
      : [
          motions(
            "trap",
            "Trap heading",
            s.pose.trap,
            new Vector3(),
            new Vector3(0, 0, 1),
          ),
        ]),
    motions("first", "First roll", s.pose.roll, m.first, m.i),
    motions("last", "Second roll", s.pose.turn, m.last, m.v),
  ];
  const free = joints.filter((j) => j.range !== undefined);
  const tightest = free.reduce((n, j) => Math.min(n, j.range!), Infinity);
  const limiting = free
    .filter((j) => j.range! < 180 && j.range! - tightest < 1e-9)
    .map((j) => j.part);
  return { position, direction, limiting, joints };
}
