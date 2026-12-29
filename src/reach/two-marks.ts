import type { Session } from "./session";
import { build, fixedBy } from "./model";
import { clamp, nearestTwo, twoGeometry, type TwoRequest } from "./two-cuts";

export type MarkRow = {
  connector: number;
  first: number;
  last: number;
  count: number;
  best: number;
};
export function twoMarks(s: Session, point: number[], r: TwoRequest) {
  const g = twoGeometry(s, point, r),
    free = nearestTwo(s, point, r).fit;
  const m = build(s.pose);
  const fixed = fixedBy(s.locks, "pipe");
  const a = Math.ceil((fixed ? m.cut : r.minConnector) * 16),
    b = Math.floor((fixed ? m.cut : r.maxConnector) * 16);
  const lo = Math.ceil(g.domain.minCut * 16),
    hi = Math.floor(g.domain.maxCut * 16);
  const rows: MarkRow[] = [];
  const failure =
    g.failure ??
    (a > b ? "no connector marks" : lo > hi ? "no outlet marks" : null);
  if (!free || failure)
    return { failure, free, rows, count: 0, best: null, rounded: null };
  // All pairs share a best turn. At this turn the squared miss at a fixed
  // connector is the squared distance to the outlet line plus a scalar square.
  const turn = free.pose.turn,
    axis = build({ ...s.pose, turn }).axis;
  const check = (i: number, j: number) =>
    g.fit(turn, i / 16 + 2 * g.f, j / 16 + g.f);
  const rounded = check(
    clamp(Math.round(free.connector * 16), a, b),
    clamp(Math.round(free.outlet * 16), lo, hi),
  );
  let best = rounded,
    count = 0;
  for (let i = a; i <= b; i++) {
    const delta = g.q.clone().addScaledVector(g.v, -(i / 16 + 2 * g.f));
    const L = delta.dot(axis);
    const center = 16 * (L - g.f),
      j = clamp(Math.round(center), lo, hi);
    const fit = check(i, j);
    if (fit.miss < best.miss) best = fit;
    if (!fit.inside) continue;
    const d = delta.addScaledVector(axis, -L).length(),
      t = r.tolerance + 1e-9;
    const half = 16 * Math.sqrt(Math.max(0, (t - d) * (t + d)));
    let left = Math.min(j, Math.max(lo, Math.ceil(center - half)));
    let right = Math.max(j, Math.min(hi, Math.floor(center + half)));
    // Resolve exact integer boundaries in the same forward model as acceptance.
    if (left < j && !check(i, left).inside) left++;
    if (left > lo && check(i, left - 1).inside) left--;
    if (right > j && !check(i, right).inside) right--;
    if (right < hi && check(i, right + 1).inside) right++;
    rows.push({
      connector: i / 16,
      first: left / 16,
      last: right / 16,
      count: right - left + 1,
      best: j / 16,
    });
    count += right - left + 1;
  }
  return {
    free,
    best,
    rounded,
    rows,
    count,
    failure: count ? null : "no pair inside allowance",
  };
}
