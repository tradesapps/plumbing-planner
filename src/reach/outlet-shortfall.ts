import { Vector3 } from "three";
import { coneCuts, coneWindows, type ConeQuery } from "./cone-window";
import { goalAxis, axisError, nearestOutlet } from "./outlet-cone";
import { build, RAD } from "./model";
import type { Session } from "./session";
import type { Span } from "./segment";

// Direction changes on a circle as the last bend turns. Only a maximum
// of the dot product or a clipped endpoint can minimize the angle.
// When the entire circle ties, use the angular optimum for position too.
function candidates(
  s: Session,
  axis: Vector3,
  turns: Span[],
  pointBest: number,
) {
  const projection = (turn: number) =>
    build({ ...s.pose, turn }).axis.dot(axis);
  const zero = projection(0),
    opposite = projection(180);
  const a = (zero - opposite) / 2,
    b = projection(90) - (zero + opposite) / 2;
  const peak = Math.atan2(b, a) / RAD;
  const angles = turns.flatMap(([lo, hi]) => [
    lo,
    hi,
    ...[peak, pointBest].filter((t) => t >= lo && t <= hi),
  ]);
  return [...new Set(angles)];
}
export function outletShortfall(s: Session, point: number[], r: ConeQuery) {
  const target = goalAxis(r);
  if (!target) throw Error("Enter the desired axis and angle allowance.");
  const { axis, degrees, ...free } = r;
  const positions = coneWindows(s, point, free);
  const preserveDirection = nearestOutlet(s, point, r);
  const preservePosition = nearestOutlet(s, point, free);
  function report(
    fit:
      | NonNullable<typeof preserveDirection.fit>
      | ReturnType<typeof coneCuts>["fit"],
  ) {
    const actual = axisError(fit.axis, r)!;
    const extraDistance = Math.max(0, fit.miss - r.tolerance);
    const extraDegrees = Math.max(0, actual - degrees!);
    return { ...fit, degrees: actual, extraDistance, extraDegrees };
  }
  const fixedDirection = preserveDirection.fit;
  const keepAxis = fixedDirection
    ? report(
        coneCuts(
          s,
          point,
          {
            ...r,
            tolerance: Math.max(r.tolerance, fixedDirection.miss) + 1e-10,
          },
          fixedDirection.pose.turn,
          fixedDirection.cut,
        ).fit,
      )
    : null;
  const turns = positions.turns;
  const options = preservePosition.fit
    ? candidates(s, target, turns, preservePosition.fit.pose.turn).map((turn) =>
        report(coneCuts(s, point, free, turn).fit),
      )
    : [];
  options.sort((x, y) =>
    Math.abs(x.degrees - y.degrees) < 1e-11
      ? x.miss - y.miss
      : x.degrees - y.degrees,
  );
  const keepPoint = options[0] ?? null;
  return {
    keepAxis,
    keepPoint,
    axisBlock: preserveDirection.domain.failure,
    pointBlock: positions.failure,
    compatible:
      !!keepAxis &&
      keepAxis.extraDistance <= 1e-9 &&
      keepAxis.extraDegrees <= 1e-9,
  };
}
