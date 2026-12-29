import { Vector3 as V } from "three";
import { build, DEPTH } from "./model";
import { projectBalls } from "./ball-projection";
import { floorPoint, support, type Line } from "./cut-support";
import { retarget } from "./retarget";
import type { Session } from "./session";
import type { LabLimits } from "./lab-pair";
type Choice = {
  adjust: number[];
  distance: number;
  shift: number[];
  goal: number[];
  plan: NonNullable<ReturnType<typeof retarget>["plan"]>;
};
export function nearestFree(
  s: Session,
  limits: LabLimits,
  shift: number[],
  resolution = 1e-6,
  budget = 48,
) {
  if (
    !Number.isInteger(budget) ||
    budget < 1 ||
    budget > 128 ||
    !(resolution > 0) ||
    !Number.isFinite(resolution)
  )
    throw Error("Use 1–128 trials and positive resolution.");
  const initial = retarget(s, limits, shift);
  const { tolerance: r, errors: e } = limits;
  const lo = limits.minCut + e.outlet;
  let hi = limits.maxCut - e.outlet;
  let best: Choice | null = null,
    lower = 0,
    trials = 0;
  function done(
    status: "bounded" | "blocked" | "empty" | "unresolved" | "budget exhausted",
    reason: string | null = null,
  ) {
    return {
      status,
      reason,
      trials,
      best,
      lower,
      uncertainty: best ? Math.max(0, best.distance - lower) : null,
      resolution,
    };
  }
  if (initial.plan) {
    best = {
      adjust: [0, 0, 0],
      shift,
      goal: initial.goal.point,
      distance: 0,
      plan: initial.plan,
    };
    return done("bounded");
  }
  const seed = initial.minimum.best;
  if (!seed) return done("blocked", initial.minimum.reason);
  if (lo > hi)
    return done("unresolved", "Numerically ambiguous stock boundary.");
  // #193: for every length, among admissible turns the one nearest
  // the goal's azimuth minimizes the required target movement. The
  // endpoint balls are necessary even when the error arc is wide.
  const goal = new V(...initial.goal.point);
  let cut = seed.cut;
  const lines: Line[] = [
    { slope: 0, offset: Math.max(0, seed.shortfall - 2e-9) },
  ];
  const visited = new Set<number>();
  while (trials < budget) {
    if (visited.has(cut))
      return done("unresolved", "No new probe at machine precision.");
    visited.add(cut);
    trials++;
    const balls = [];
    for (const dc of new Set([-e.connector, e.connector]))
      for (const dl of new Set([-e.outlet, e.outlet]))
        for (const dt of new Set([-e.turn, e.turn]))
          balls.push(
            build({
              ...s.pose,
              gap: s.pose.gap + dc,
              tail: cut - DEPTH + dl,
              turn: seed.turn + dt,
            }),
          );
    const p = projectBalls(
      goal,
      balls.map((b) => b.point),
      r,
    );
    if (!p) {
      // If two tips separate by more than the diameter, projecting their
      // separation on the current separation direction bounds any legal cut.
      let reduced = false;
      for (const [i, a] of balls.entries())
        for (const b of balls.slice(i + 1)) {
          const d = a.point.clone().sub(b.point),
            excess = d.length() - 2 * r - 2e-10;
          if (excess <= 0) continue;
          const slope = d.normalize().dot(a.axis.clone().sub(b.axis));
          if (excess + Math.min((lo - cut) * slope, (hi - cut) * slope) > 0)
            return done(
              "empty",
              "Two tips exceed the diameter throughout stock.",
            );
          if (slope > 0) {
            hi = Math.min(hi, cut - excess / slope);
            reduced = true;
          }
        }
      if (!reduced)
        return done("unresolved", "No stable contact or separating pair.");
    } else {
      const delta = p.clone().sub(goal);
      const next = shift.map((x, i) => x + delta.getComponent(i));
      const check = retarget(s, limits, next, cut);
      if (check.plan && (!best || delta.length() < best.distance))
        best = {
          distance: delta.length(),
          adjust: delta.toArray(),
          shift: next,
          goal: check.goal.point,
          plan: check.plan,
        };
      lines.push(support(goal, p, balls, cut, r));
    }
    const floor = floorPoint(lines, lo, hi);
    lower = Math.max(lower, floor.lower);
    if (best && best.distance - lower <= resolution) return done("bounded");
    cut = floor.cut;
  }
  return done("budget exhausted");
}
