import { connectorTurn, type CutTurnRequest } from "./connector-turn";
import { build, RAD, wrap } from "./model";
import { recall, type Session } from "./session";
import { fallError } from "./fall-error";

// Squared transverse distance and squared unit-axis chord are both
// C + A cos(t) + B sin(t). Use the actual geometry at each extremum.
function peak(value: (angle: number) => number, turn: number, error: number) {
  const x = value(0),
    y = value(180);
  const phase = Math.atan2(value(90) - (x + y) / 2, (x - y) / 2) / RAD;
  const angles = [turn - error, turn + error];
  if (Math.abs(wrap(phase - turn)) <= error) angles.push(phase);
  return angles
    .map((t) => ({ turn: wrap(t), squared: value(t) }))
    .sort((a, b) => b.squared - a.squared)[0];
}

// Compute the shared stock and axial data once per plot. A selected
// pair always goes back through the full verifier before application.
export function prepareWindow(s: Session, r: CutTurnRequest) {
  const { idealCut, minCut, maxCut, saw, error } = connectorTurn(s, {
    ...r,
    cut: undefined,
  });
  const target = recall(s);
  return (turn: number) => {
    if (!Number.isFinite(turn) || Math.abs(turn) > 180)
      throw Error("Choose a turn from −180° to 180°.");
    if (r.cut !== undefined && (!Number.isFinite(r.cut) || r.cut < 0))
      throw Error("Enter a finite, nonnegative comparison length.");
    const { connector, exit } = fallError(
      { ...s, pose: { ...s.pose, turn } },
      r.minimum ?? 0.25,
      0,
      error,
    );
    const lateral = peak(
      (t) => {
        const m = build({ ...s.pose, turn: t });
        const d = m.point.sub(target.point);
        return d.addScaledVector(m.v, -d.dot(m.v)).lengthSq();
      },
      turn,
      error,
    );
    const chord = peak(
      (t) => build({ ...s.pose, turn: t }).axis.distanceToSquared(target.axis),
      turn,
      error,
    );
    const direction =
      (2 * Math.asin(Math.min(1, Math.sqrt(chord.squared) / 2))) / RAD;
    const slack = r.limits.position ** 2 - lateral.squared;
    const radius = Math.sqrt(Math.max(0, slack)) - saw;
    const lo = Math.max(idealCut - radius, minCut + saw);
    const hi = Math.min(idealCut + radius, maxCut - saw);
    const reason =
      !connector.meets || !exit.meets
        ? "grade"
        : direction > r.limits.direction + 1e-9
          ? "direction"
          : slack < 0
            ? "lateral"
            : radius < 0
              ? "saw"
              : lo > hi
                ? "stock"
                : undefined;
    const ticks: number[] = [];
    if (!reason)
      for (let i = Math.ceil(lo * 16); i <= Math.floor(hi * 16); i++)
        ticks.push(i / 16);
    return {
      turn,
      idealCut,
      peakDistance: Math.sqrt(lateral.squared),
      distanceTurn: lateral.turn,
      direction,
      directionTurn: chord.turn,
      reason,
      interval: reason ? null : ([lo, hi] as [number, number]),
      ticks,
      margin: reason
        ? null
        : Math.min(
            (r.cut ?? build(s.pose).cut) - lo,
            hi - (r.cut ?? build(s.pose).cut),
          ),
    };
  };
}
export function cutWindow(s: Session, r: CutTurnRequest, turn: number) {
  return prepareWindow(s, r)(turn);
}
