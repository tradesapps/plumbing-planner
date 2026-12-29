import { Vector3 } from "three";
import {
  build,
  conflict,
  DEPTH,
  parts,
  inletCut,
  inletExposure,
  RAD,
  type Pose,
  type Target,
} from "./model";
import type { Session } from "./session";
import type { CutLimits } from "./cut-limits";
import { useThreeFamily } from "./three-families";

function datums(p: Pose) {
  if (p.trap === null || p.tail === null)
    throw Error("Compare two rigid traps with outlet pipes.");
  const m = build(p);
  const shift = (v: Vector3, a: Vector3, d: number) =>
    v.clone().addScaledVector(a, d);
  function pair(
    start: Vector3,
    end: Vector3,
    enter: Vector3,
    leave = enter,
    length?: number,
  ) {
    return { start, end, enter, leave, length };
  }
  return {
    trap: pair(
      new Vector3(),
      shift(m.start, m.i, -inletExposure(p)!),
      new Vector3(0, 0, -1),
      m.i,
    ),
    lead: pair(
      shift(m.start, m.i, -inletExposure(p)! - DEPTH),
      shift(m.start, m.i, DEPTH),
      m.i,
      m.i,
      inletCut(p),
    ),
    first: pair(m.start, m.face1, m.i, m.v),
    pipe: pair(
      shift(m.face1, m.v, -DEPTH),
      shift(m.face2, m.v, DEPTH),
      m.v,
      m.v,
      m.cut,
    ),
    last: pair(m.face2, m.face, m.v, m.axis),
    tail: pair(
      shift(m.face, m.axis, -DEPTH),
      m.point,
      m.axis,
      m.axis,
      m.tailCut!,
    ),
  };
}
const deltaAngle = (a: Vector3, b: Vector3) =>
  Math.atan2(a.clone().cross(b).length(), a.dot(b)) / RAD;
export function placementDiff(s: Session, next: Pose) {
  const p = s.pose,
    blocked = conflict(p, next, s.locks);
  if (blocked) throw Error("Cannot move held " + blocked + ".");
  const before = datums(p),
    after = datums(next);
  return parts.map((part, index) => {
    const a = before[part],
      b = after[part];
    const holds = parts
      .slice(index)
      .flatMap((key) =>
        s.locks[key] === "free" ? [] : [{ part: key, state: s.locks[key] }],
      );
    const start = a.start.distanceTo(b.start),
      end = a.end.distanceTo(b.end);
    const degrees = Math.max(
      deltaAngle(a.enter, b.enter),
      deltaAngle(a.leave, b.leave),
    );
    const moved = Math.max(start, end) > 1e-7 || degrees > 1e-6;
    const difference = a.length === undefined ? null : b.length! - a.length;
    const changedProduct =
      (part === "first" || part === "last") && p.angle !== next.angle;
    const action = holds.length
      ? "held"
      : changedProduct
        ? "different bend"
        : difference !== null && Math.abs(difference) > 1e-7
          ? difference < 0
            ? "shorter"
            : "longer"
          : moved
            ? "moved"
            : "unchanged";
    return {
      part,
      action,
      holds,
      start,
      end,
      degrees,
      oldCut: a.length,
      newCut: b.length,
      difference,
      oldAngle: changedProduct ? p.angle : undefined,
      newAngle: changedProduct ? next.angle : undefined,
    };
  });
}
export function comparePlacement(
  s: Session,
  t: Target,
  angle: Pose["angle"],
  heading: number,
  station?: number,
  limits?: CutLimits,
  minimum?: number,
) {
  const next = useThreeFamily(
    s,
    t,
    angle,
    heading,
    undefined,
    station,
    limits,
    minimum,
  );
  return {
    pose: next.pose,
    parts: placementDiff(s, next.pose),
    note: "Inches at pipe cut ends or fitting faces. Difference = proposed minus accepted cut. Degrees = larger axis change. Geometry does not determine reuse.",
  };
}
