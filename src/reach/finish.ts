import { Vector3 as V } from "three";
import { build, DEPTH, parts } from "./model";
import { apply, type Session } from "./session";
import { minimumProjection, validateErrors } from "./two-error";
import { goalAxis, axisError } from "./outlet-cone";
import { twoGeometry } from "./two-cuts";
import type { LabLimits } from "./lab-pair";

export type FinishRequest = LabLimits & { axis: number[]; point: number[] };
function source(s: Session) {
  const { trap, lead, angle, gap, roll, turn, tail } = s.pose;
  return [
    trap,
    lead,
    angle,
    gap,
    roll,
    turn,
    tail,
    ...parts.map((k) => s.locks[k]),
  ];
}
export type FinishCut = {
  type: "finishCut";
  before: ReturnType<typeof source>;
  request: FinishRequest;
  cut: number;
  exposure?: number;
};

export function finishWindow(s: Session, r: FinishRequest) {
  if (s.locks.last === "free" || s.locks.tail !== "free")
    throw Error("Fix the last elbow and leave the outlet free.");
  const p = s.pose,
    m = build(p),
    e = r.errors;
  validateErrors(e);
  const target = goalAxis(r);
  if (!target) throw Error("Give the required exit direction.");
  // A missing pipe has a valid face and axis. Only stock validation
  // needs a placeholder extension. The physical pose stays untouched.
  const g = twoGeometry(
    { ...s, pose: { ...p, tail: p.tail ?? 1 } },
    r.point,
    r,
  );
  const goal = new V(...r.point);
  const worst = (direction: V) => minimumProjection(p, direction, e.turn);
  const directionTurn = worst(target);
  const degrees = axisError(
    build({ ...p, turn: directionTurn }).axis.toArray(),
    r,
  )!;
  const gradeTurn = worst(new V(0, 0, -1));
  const highest = build({ ...p, turn: gradeTurn }).axis;
  const zLimit =
    r.minimumFall === undefined
      ? null
      : -r.minimumFall / Math.hypot(12, r.minimumFall);
  const turn = worst(goal.clone().sub(m.last));
  const axis = build({ ...p, turn }).axis;
  const base = {
    directionTurn,
    degrees,
    gradeTurn,
    connectorZ: m.v.z,
    exitZ: highest.z,
    zLimit,
    turn,
    connector: m.cut,
    original: m.tailCut,
  };
  const none = (reason: string) => ({
    ...base,
    reason,
    span: null,
    marks: [],
    choice: null,
    keep: false,
  });
  if (
    m.cut - e.connector < r.minConnector - 1e-12 ||
    m.cut + e.connector > r.maxConnector + 1e-12
  )
    return none("Connector measurement exceeds stock.");
  if (degrees > r.degrees + 1e-9) return none("Fixed bend misses direction.");
  if (zLimit !== null && (m.v.z > zLimit + 1e-12 || highest.z > zLimit + 1e-12))
    return none("Fall outside the limit.");
  let lo = r.minCut,
    hi = r.maxCut;
  for (const dc of [-e.connector, e.connector]) {
    // v·axis is constant in the last roll, so the same limiting turn
    // covers both connector extremes and all positive exit lengths.
    const w = goal.clone().sub(m.last).addScaledVector(m.v, -dc);
    const foot = w.dot(axis),
      radial = w.addScaledVector(axis, -foot).length();
    if (radial > r.tolerance + 1e-11)
      return none("Target outside the fixed outlet line allowance.");
    const h = Math.sqrt(
      Math.max(0, (r.tolerance - radial) * (r.tolerance + radial)),
    );
    lo = Math.max(lo, foot - g.f - h);
    hi = Math.min(hi, foot - g.f + h);
  }
  lo += e.outlet;
  hi -= e.outlet;
  if (lo > hi + 1e-12)
    return none("No common length within saw and stock limits.");
  const mid = (lo + hi) / 2;
  if (lo > hi) lo = hi = mid;
  const marks = [16, 32, 64, 128].flatMap((d) => {
    const first = Math.ceil((lo - 1e-12) * d) / d,
      last = Math.floor((hi + 1e-12) * d) / d;
    return first > last
      ? []
      : [
          {
            d,
            first,
            last,
            count: Math.round((last - first) * d) + 1,
            choice: Math.max(first, Math.min(last, Math.round(mid * d) / d)),
          },
        ];
  });
  const keep =
    m.tailCut !== null && m.tailCut >= lo - 1e-12 && m.tailCut <= hi + 1e-12;
  return {
    ...base,
    reason: null,
    span: [lo, hi] as const,
    marks,
    keep,
    choice: keep ? m.tailCut! : (marks[0]?.choice ?? mid),
  };
}
export function finishCut(s: Session, c: FinishCut) {
  if (
    c.type !== "finishCut" ||
    Object.keys(c).some(
      (k) => !["type", "before", "request", "cut", "exposure"].includes(k),
    ) ||
    JSON.stringify(c.before) !== JSON.stringify(source(s))
  )
    throw Error("Check the original assembly and cut command.");
  const r = c.request,
    e = r.errors,
    range = finishWindow(s, r);
  if (
    !range.span ||
    !Number.isFinite(c.cut) ||
    c.cut < range.span[0] - 1e-12 ||
    c.cut > range.span[1] + 1e-12
  )
    throw Error(range.reason ?? "Cut outside the verified interval.");
  // An existing pipe stores its exposure. Adding the socket depth and
  // subtracting it again need not preserve that exact floating-point value.
  if (
    c.exposure !== undefined &&
    (!Number.isFinite(c.exposure) ||
      c.exposure <= 0 ||
      c.exposure + DEPTH !== c.cut)
  )
    throw Error("Exposure must match the verified cut.");
  const next = apply(s, {
    type: "place",
    change: {
      tail:
        c.exposure ?? (c.cut === range.original ? s.pose.tail : c.cut - DEPTH),
    },
  });
  const goal = new V(...r.point);
  const corners = [-e.connector, e.connector].flatMap((dc) =>
    [-e.outlet, e.outlet].map((dl) => {
      const p = {
        ...next.pose,
        gap: s.pose.gap + dc,
        tail: next.pose.tail! + dl,
      };
      const turn = minimumProjection(
        p,
        goal.clone().sub(build(p).last),
        e.turn,
      );
      const tip = build({ ...p, turn }).point;
      return { dc, dl, turn, point: tip.toArray(), miss: goal.distanceTo(tip) };
    }),
  );
  const worst = corners.sort((a, b) => b.miss - a.miss)[0];
  if (worst.miss > r.tolerance + 1e-9)
    throw Error("Fixed outlet did not pass replay.");
  return { next, worst };
}
export function finish(s: Session, r: FinishRequest, requested?: number) {
  const range = finishWindow(s, r);
  if (!range.span) return { range, plan: null };
  const command: FinishCut = {
    type: "finishCut",
    before: source(s),
    request: r,
    cut: requested ?? range.choice,
  };
  const plan = finishCut(s, command);
  return {
    range,
    plan: {
      ...plan,
      cut: command.cut,
      replay: { start: s, commands: [command] },
    },
  };
}
