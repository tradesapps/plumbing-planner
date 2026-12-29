import {
  build,
  DEPTH,
  fixedBy,
  frame,
  MAX_GAP,
  RAD,
  type Part,
  type Pose,
  type Target,
} from "./model";
import { exitFamilies } from "./exit-families";
import { adopt, type Session } from "./session";

export type MarkLimits = {
  maxInlet?: number;
  maxConnector?: number;
  tolerance?: number;
};
const depth = 2 * DEPTH;
function marks(first: number, last: number, cap?: number, held?: number) {
  const max = cap ?? last;
  if (held !== undefined) return held <= max ? [held] : [];
  const end = Math.floor(Math.min(last, max) * 16);
  return Array.from(
    { length: Math.max(0, end - first + 1) },
    (_, i) => (first + i) / 16,
  );
}
function nearest(a: number[], cut: number) {
  const i = Math.max(0, Math.min(a.length - 1, Math.round((cut - a[0]) * 16)));
  return a[i];
}

export function exitMarks(
  s: Session,
  t: Target,
  path: number,
  limits: MarkLimits = {},
  both = true,
) {
  const { maxInlet, maxConnector, tolerance } = limits;
  for (const v of [maxInlet, maxConnector, tolerance])
    if (v !== undefined && (!Number.isFinite(v) || v < 0))
      throw Error("Use nonnegative finite limits in inches.");
  const fit = exitFamilies(s, t, both).choices[path - 1];
  if (!Number.isInteger(path) || !fit)
    throw Error("Choose a verified family path.");
  const p = fit.pose,
    holdA = !!fixedBy(s.locks, "lead"),
    holdB = !!fixedBy(s.locks, "pipe");
  const a = marks(25, 36 + depth, maxInlet, holdA ? fit.leadCut : undefined);
  const b = marks(
    24,
    MAX_GAP + depth,
    maxConnector,
    holdB ? fit.connectorCut : undefined,
  );
  const info = {
    path,
    angle: p.angle,
    exactInlet: fit.leadCut,
    exactConnector: fit.connectorCut,
    heldInlet: holdA,
    heldConnector: holdB,
    tolerance: tolerance ?? null,
    domain: a.length * b.length,
    rows: b.length,
  };
  if (!a.length || !b.length)
    return {
      ...info,
      checked: 0,
      baseline: null,
      best: null,
      status: "empty" as const,
    };
  const u = t.axis.clone().normalize();
  function candidate(inlet: number, connector: number) {
    const pose: Pose = {
      ...p,
      lead: holdA ? p.lead : inlet - depth,
      gap: holdB ? p.gap : connector - depth,
    };
    const m = build(pose),
      delta = m.point.clone().sub(t.point),
      miss = delta.length();
    const degrees =
      Math.atan2(m.axis.clone().cross(u).length(), m.axis.dot(u)) / RAD;
    return { pose, inlet, connector, miss, vector: delta.toArray(), degrees };
  }
  const baseline = candidate(
    nearest(a, fit.leadCut),
    nearest(b, fit.connectorCut),
  );
  const m = build(p);
  const direction = frame(p.trap).i;
  let best: ReturnType<typeof candidate> | undefined,
    checked = 0;
  // With connector cut fixed, varying the inlet translates the end
  // along a unit vector. Squared error is a convex quadratic. Its two
  // bracketing marks include a minimizer, including stock boundaries.
  for (const connector of b) {
    const offset = m.point
      .clone()
      .sub(t.point)
      .addScaledVector(m.v, connector - fit.connectorCut);
    const ideal = fit.leadCut - offset.dot(direction);
    const idx = Math.min(a.length - 1, Math.max(0, (ideal - a[0]) * 16));
    for (const k of new Set([Math.floor(idx), Math.ceil(idx)])) {
      const row = candidate(a[k], connector);
      checked++;
      if (!best || row.miss < best.miss) best = row;
    }
  }
  if (!best) throw Error("No tape candidate.");
  const status =
    tolerance === undefined
      ? "measured"
      : best.miss <= tolerance && best.degrees <= 1e-6
        ? "within"
        : "outside";
  return { ...info, checked, baseline, best, status };
}
export function useExitMarks(
  s: Session,
  t: Target,
  path: number,
  limits: MarkLimits,
  pin?: Part,
  both = true,
) {
  const r = exitMarks(s, t, path, limits, both);
  if (r.status !== "within" || !r.best)
    throw Error(
      "Set an explicit tolerance covering the verified tape miss before accepting.",
    );
  return adopt(s, r.best.pose, pin);
}
