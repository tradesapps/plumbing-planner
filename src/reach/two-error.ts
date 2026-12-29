import { Vector3 } from "three";
import { build, fixedBy, wrap, RAD, conflict, type Pose } from "./model";
import type { Session } from "./session";
import { axisError, goalAxis } from "./outlet-cone";
import { fallError } from "./fall-error";
import { twoGeometry, type TwoRequest } from "./two-cuts";
import { twoSlice } from "./two-windows";

export type Errors = { connector: number; outlet: number; turn: number };
export function minimumProjection(
  pose: Pose,
  direction: Vector3,
  error: number,
) {
  if (error === 0) return pose.turn;
  const dot = (turn: number) => direction.dot(build({ ...pose, turn }).axis);
  const zero = dot(0),
    pi = dot(180);
  const min = Math.atan2((zero + pi) / 2 - dot(90), (pi - zero) / 2) / RAD;
  const start = pose.turn - error,
    end = pose.turn + error;
  const turns = [
    start,
    end,
    ...[min - 360, min, min + 360].filter((t) => start <= t && t <= end),
  ];
  return wrap(turns.sort((a, b) => dot(a) - dot(b))[0]);
}
export function twoError(
  s: Session,
  point: number[],
  r: TwoRequest,
  p: Pose,
  e: Errors,
) {
  return inspect(s, point, r, p, e, false);
}
export function heldError(
  s: Session,
  point: number[],
  r: TwoRequest,
  p: Pose,
  e: Errors,
) {
  if (
    !fixedBy(s.locks, "pipe") ||
    fixedBy(s.locks, "last") ||
    p.gap !== s.pose.gap
  )
    throw Error("Use the held connector and a free last bend.");
  // The nominal pose stays locked. Only the hypothetical error envelope
  // includes deviations around the accepted connector measurement.
  return inspect(s, point, r, p, e, true);
}
function inspect(
  s: Session,
  point: number[],
  r: TwoRequest,
  p: Pose,
  e: Errors,
  measurement: boolean,
) {
  validateErrors(e);
  const g = twoGeometry(s, point, r);
  if (g.failure) throw Error(g.failure);
  if (
    conflict(s.pose, p, s.locks) ||
    (!measurement && fixedBy(s.locks, "pipe") && e.connector) ||
    (fixedBy(s.locks, "last") && e.turn) ||
    (fixedBy(s.locks, "tail") && e.outlet)
  )
    throw Error("Cannot vary a held part.");
  const model = build(p);
  const stock = {
    connector:
      Math.min(model.cut - r.minConnector, r.maxConnector - model.cut) -
      e.connector,
    outlet:
      Math.min(model.tailCut! - r.minCut, r.maxCut - model.tailCut!) - e.outlet,
  };
  if (stock.connector < -1e-12 || stock.outlet < -1e-12)
    return {
      covered: false,
      stock,
      reason: "outside stock",
      position: null,
      direction: null,
      fall: null,
    };
  const goal = new Vector3(...point),
    axis = goalAxis(r);
  // For fixed turn, convexity puts the worst distance at a cut corner.
  // For fixed cuts, positive outlet length makes minimum dot the worst turn.
  const corners = [...new Set([-e.connector, e.connector])].flatMap((a) =>
    [...new Set([-e.outlet, e.outlet])].map((b) => {
      const at = { ...p, gap: p.gap + a, tail: p.tail! + b };
      const turn = minimumProjection(
        at,
        goal.clone().sub(build(at).last),
        e.turn,
      );
      const end = build({ ...at, turn }),
        miss = end.point.distanceTo(goal);
      return {
        turn,
        connector: end.cut,
        outlet: end.tailCut!,
        point: end.point.toArray(),
        miss,
        margin: r.tolerance - miss,
      };
    }),
  );
  const position = corners.sort((a, b) => b.miss - a.miss)[0];
  const t = axis ? minimumProjection(p, axis, e.turn) : p.turn;
  const degrees = axisError(build({ ...p, turn: t }).axis.toArray(), r);
  const direction =
    degrees === null
      ? null
      : { turn: t, degrees, margin: r.degrees! - degrees };
  const fall =
    r.minimumFall === undefined
      ? null
      : fallError({ ...s, pose: p }, r.minimumFall, 0, e.turn);
  const reason =
    position.margin < -1e-9
      ? "position"
      : direction && direction.margin < -1e-9
        ? "direction"
        : fall && (!fall.connector.meets || !fall.exit.meets)
          ? "fall"
          : null;
  return { covered: !reason, reason, stock, position, direction, fall };
}
export function checkTwoSetting(
  s: Session,
  point: number[],
  r: TwoRequest,
  turn: number,
  connector: number,
  cut: number,
  errors: Errors,
) {
  if (![turn, connector, cut].every(Number.isFinite))
    throw Error("Enter both cuts and a roll.");
  const { fit } = twoSlice(s, point, r, turn, connector, cut);
  return { fit, range: twoError(s, point, r, fit.pose, errors) };
}

export function validateErrors(e: Errors) {
  if (
    !e ||
    typeof e !== "object" ||
    Object.keys(e).some((k) => !["connector", "outlet", "turn"].includes(k)) ||
    ![e.turn, e.connector, e.outlet].every(
      (x) => Number.isFinite(x) && x >= 0,
    ) ||
    e.turn > 180
  )
    throw Error("Use nonnegative saw errors and a roll error up to 180°.");
}
