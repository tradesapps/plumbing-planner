import { continuous } from "./gauge-bound";
import { Vector3 as V } from "three";
import { gauge, uncertainty, type Gauge, type Reading } from "./gauge";
import { gaugePacket } from "./gauge-trial";
import { reverse, checkReverse } from "./reverse";
import { elbows, riser, type Riser } from "./riser";
import type { Dimensions } from "./fall-budget";

// The tap moves along a straight line, including the change in height
// demanded by the downstream drain. Solve the perpendicular constraint
// before attempting the upper fittings. No angular grid.
export function pointTap(t: Riser, point: V, source: Dimensions) {
  const a = t.start.h;
  if (
    ![point.x, point.y, point.z].every(Number.isFinite) ||
    Math.abs(point.y - t.trial.slab / 2) > 1e-9
  )
    throw Error("Aim at the mid-plane");
  const build = (z: number, roll: number) =>
    reverse(
      a.r,
      { ...a.settings, source },
      { ...a.low, z },
      { ...a.choice, roll },
    );
  const level = build(point.z, 0);
  const delta = build(point.z + 1, 0).tap.sub(level.tap);
  const along = delta.dot(level.w);
  if (Math.abs(along) < 1e-8) return null;
  const ray = point.clone().sub(level.tap);
  const tap = level.tap
    .clone()
    .addScaledVector(delta, ray.dot(level.w) / along);
  const target = point.clone().sub(tap);
  if (target.y <= 0) return null;
  // Positive roll is toward the outside of the arm in plan.
  const sign = Math.sign(a.r.main.x - a.shower.x);
  const lateral = new V(level.w.z, 0, -level.w.x)
    .normalize()
    .multiplyScalar(sign);
  const roll =
    (Math.atan2(target.dot(lateral), target.dot(level.up)) * 180) / Math.PI;
  if (Math.abs(roll) > 45) return null;
  const loose = build(point.z, roll);
  const { lower, upper } = loose.q;
  if (a.q.t < lower || a.q.t > upper) return null;
  const fraction = lower === upper ? 0 : (a.q.t - lower) / (upper - lower);
  const h = reverse(
    a.r,
    { ...loose.settings, fraction },
    loose.low,
    loose.choice,
  );
  if (h.q.target.distanceTo(a.q.target) > 1e-9) return null;
  if (h.bore.distanceTo(point) > 1e-8 || h.residual > 1e-8) return null;
  return h;
}
export function relative(t: Riser, fixed: Gauge): Reading {
  const offset = (p: V, q: V) => ({ x: p.x - q.x, z: p.z - q.z });
  return {
    bottom: offset(fixed.bottom, t.trial.lower),
    top: offset(fixed.top, t.trial.upper),
    diameter: fixed.m.diameter,
  };
}
export function score(trial: Riser, fixed: Gauge, error: number) {
  const reading = relative(trial, fixed);
  const view = gauge(trial, reading);
  const worst = uncertainty(trial, reading, error);
  const margin = Math.min(worst.reserve, worst.frame);
  return { trial, reading, view, worst, margin };
}
export type Proposal = ReturnType<typeof score>;
export function refit(
  t: Riser,
  m: Reading,
  error: number,
  source: Dimensions = t.trial.h.settings.source,
  budget = 25,
) {
  if (!Number.isInteger(budget) || budget < 0)
    throw Error("Expected a whole number of aim points");
  const fixed = gauge(t, m);
  const mid = fixed.bottom.clone().lerp(fixed.top, 0.5);
  const base = score(t, fixed, error);
  const plans: Proposal[] = [];
  const ticks = [0, -1, 1, -2, 2];
  const aims = ticks
    .flatMap((i) => ticks.map((j) => ({ x: i / 32, z: j / 32 })))
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  let tested = 0,
    aligned = 0;
  let center: {
    rear: number;
    hub: number;
    roll: number;
    count: number;
    fails: string[];
  } | null = null;
  for (const { x, z } of aims.slice(0, budget)) {
    tested++;
    const h = pointTap(t, mid.clone().add(new V(x, 0, z)), source);
    if (!h) continue;
    aligned++;
    const start = checkReverse(h, "angled", t.trial.behind);
    if (tested === 1)
      center = {
        rear: start.rear,
        hub: h.ventTop,
        roll: h.choice.roll,
        count: 0,
        fails: start.fails.filter((x) => x !== "wall" && x !== "stud"),
      };
    for (const e of elbows(h)) {
      const trial = riser(start, e, false);
      if (trial.pass) {
        plans.push(score(trial, fixed, error));
        if (tested === 1 && center) center.count++;
      }
    }
  }
  const best =
    plans.sort((a, b) => b.margin - a.margin || b.trial.gap - a.trial.gap)[0] ??
    null;
  return {
    t,
    m,
    fixed,
    base,
    best,
    center,
    error,
    source,
    tested,
    aligned,
    total: aims.length,
    partial: tested < aims.length,
    checked: plans.length,
    clear: plans.filter((x) => x.margin >= 0).length,
  };
}
export type Refit = ReturnType<typeof refit>;
export function refitPacket(r: Refit) {
  const { t, m, error, best, source, tested, partial, total, checked, clear } =
    r;
  return {
    bounds: continuous(t.trial.h, r.fixed, error, source),
    original: gaugePacket(t, m, error),
    alternative: best ? gaugePacket(best.trial, best.reading, error) : null,
    scope:
      "The two compared routes share the same measured bore faces. New cuts, new roll, free upper terminal. Bounded aim samples only. Both routes also require their ideal coaxial opening to be inside the framing limits.",
    source,
    tested,
    partial,
    total,
    checked,
    clear,
  };
}
