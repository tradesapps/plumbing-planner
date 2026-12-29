import { build, DEPTH, MAX_GAP, fixedBy } from "./model";
import { recall, type Session } from "./session";
import { fixedTurn } from "./fixed-turn";
import { fallError } from "./fall-error";
import type { Limits } from "./fall-aim";

export type CutTurnRequest = {
  limits: Limits;
  error: number;
  saw: number;
  minimum?: number;
  minCut?: number;
  maxCut?: number;
  cut?: number;
};
const sockets = 2 * DEPTH;
function atGap(s: Session, gap: number) {
  return { ...s, pose: { ...s.pose, gap } };
}
function replay(s: Session, r: CutTurnRequest, gap: number, turn: number) {
  const pose = { ...s.pose, gap, turn };
  const checks = [...new Set(r.saw ? [gap - r.saw, gap + r.saw] : [gap])].map(
    (x) => {
      const { connector, exit, end } = fallError(
        { ...s, pose: { ...pose, gap: x } },
        r.minimum ?? 0.25,
        0,
        r.error,
        r.limits,
      );
      return {
        cut: x + sockets,
        connector: connector.rate,
        exit: exit.rate,
        status: connector.meets && exit.meets ? end!.status : "miss",
        upper: end!.upper,
      };
    },
  );
  const verified = checks.every((c) => c.status === "covered");
  return { turn, pose, checks, verified };
}
export function connectorTurn(s: Session, r: CutTurnRequest) {
  if (fixedBy(s.locks, "pipe"))
    throw Error("Leave the connector and second elbow free.");
  const {
    minCut = sockets,
    maxCut = MAX_GAP + sockets,
    saw,
    minimum = 0.25,
    error,
    limits,
  } = r;
  if (
    ![minCut, maxCut, saw].every(Number.isFinite) ||
    minCut < sockets ||
    minCut > maxCut ||
    maxCut > MAX_GAP + sockets ||
    saw < 0
  )
    throw Error(
      "Use ordered cut limits from 1½″ to 13½″ and nonnegative saw error.",
    );
  const current = fixedTurn(s, minimum, limits, error);
  const m = build(s.pose);
  // For every turn v·axis = cos(bend). A change in gap translates
  // the outlet exactly along v. Minimize the worst absolute axial error
  // independently of the remaining transverse error at every turn.
  const idealGap = s.pose.gap + recall(s).point.sub(m.point).dot(m.v);
  const low = minCut - sockets + saw,
    high = maxCut - sockets - saw;
  const base = {
    currentCut: m.cut,
    currentIntervals: current.intervals,
    idealCut: idealGap + sockets,
    minCut,
    maxCut,
    saw,
    error,
    depth: DEPTH,
  };
  if (low > high)
    return { ...base, status: "stock" as const, choices: [], intervals: [] };
  const gap =
    r.cut === undefined
      ? Math.min(high, Math.max(low, idealGap))
      : r.cut - sockets;
  if (
    (r.cut !== undefined && !Number.isFinite(r.cut)) ||
    gap < low - 1e-12 ||
    gap > high + 1e-12
  )
    throw Error("Cut and its saw error must stay inside stock limits.");
  const worst = gap + (gap < idealGap ? -saw : saw);
  const { intervals, connector } = fixedTurn(
    atGap(s, worst),
    minimum,
    limits,
    error,
  );
  const choices = intervals.map(([a, b]) => replay(s, r, gap, (a + b) / 2));
  const status = !connector.meets
    ? ("grade" as const)
    : !choices.length
      ? ("no arc" as const)
      : choices.some((x) => x.verified)
        ? ("verified" as const)
        : ("unverified" as const);
  return {
    ...base,
    status,
    cut: gap + sockets,
    gap,
    intervals,
    choices,
    worstCut: worst + sockets,
  };
}
export function tryConnectorTurn(s: Session, r: CutTurnRequest, turn: number) {
  const a = connectorTurn(s, r);
  if (
    a.status === "stock" ||
    !Number.isFinite(turn) ||
    !a.intervals.some(([x, y]) => x <= turn && turn <= y)
  )
    throw Error("No matching turn within these cut and angle bounds.");
  const choice = replay(s, r, a.gap, turn);
  if (!choice.verified) throw Error("Could not verify both extreme cuts.");
  return choice.pose;
}
