import { fallReport } from "./three-grade";
import { fixedBy, type Target, type Pose, type Part } from "./model";
import { apply, type Session } from "./session";
import { threeRanges } from "./three-ranges";
import { type Placement, useThreeCuts } from "./three-cuts";
import { type CutLimits } from "./cut-limits";
import { fallTurns } from "./fall-turn";

export function bendTrial(s: Session, angle: Pose["angle"]) {
  if (angle !== 22.5 && angle !== 45)
    throw Error("Select two 22.5° or two 45° bends.");
  return angle === s.pose.angle
    ? s
    : apply(s, { type: "place", change: { angle } });
}
export function threeFamilies(
  s: Session,
  t: Target,
  limits?: CutLimits,
  minimum?: number,
) {
  const hold = fixedBy(s.locks, "first");
  const grade = (p: Placement) => {
    const fall = fallTurns({ ...s, pose: p.pose });
    return { ...p, connectorGrade: fall.connector, exitGrade: fall.exit };
  };
  const groups = ([22.5, 45] as const).map((angle) => {
    if (hold && angle !== s.pose.angle)
      return { angle, blockedBy: hold, intervals: [], trades: [] };
    const job = bendTrial(s, angle);
    const { intervals, trades } = threeRanges(job, t, limits, minimum);
    return {
      angle,
      blockedBy: null,
      intervals: intervals.map((r) => ({ ...r, witness: grade(r.witness) })),
      trades: trades.map((r) =>
        "span" in r
          ? { ...r, span: { ...r.span, midpoint: grade(r.span.midpoint) } }
          : r,
      ),
    };
  });
  return {
    fall: fallReport(t.axis, minimum),
    acceptedAngle: s.pose.angle,
    groups,
    note: "Numerical ranges and verified examples. Grade in in/ft, positive down, null vertical. Inlet link level. Minimum applies when specified. No clearance filter.",
  };
}
export function useThreeFamily(
  s: Session,
  t: Target,
  angle: Pose["angle"],
  heading: number,
  pin?: Part,
  station?: number,
  limits?: CutLimits,
  minimum?: number,
) {
  return useThreeCuts(
    bendTrial(s, angle),
    t,
    heading,
    pin,
    station,
    limits,
    minimum,
  );
}
