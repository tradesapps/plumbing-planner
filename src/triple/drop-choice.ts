import { Vector3 as V } from "three";
import { measure, type HeightPlan } from "./height-range";
import type { Challenge } from "./return-batch";
import {
  corners,
  outletBox,
  sources,
  type Delta,
  type Reference,
} from "./outlet-box";
import { parameterize } from "./box-solve";
import { inner, planes, type Limit } from "./box-planes";

type Bound = { value: number; reason: string; source: Reference; d: Delta };
type Line = { a: number; c: number; name: string };

// Project one target onto the allowable first-pipe length. After solving
// three other cuts from XYZ, there is at most one additional variable.
// Eliminate it by pairing each lower constraint with each upper constraint.
function project(
  base: ReturnType<typeof measure>,
  d: Delta,
  limits: Limit[],
  pad: number,
) {
  const axes = base.check.axes;
  const basis = parameterize(axes, new V(...d), 0),
    next = parameterize(axes, new V(...d), 1);
  if (!basis || !next) return null;
  const direction = next.origin.map((v, i) => v - basis.origin[i]);
  const start = base.build.cuts[0];
  const lower: Line[] = [],
    upper: Line[] = [];
  let low: Bound | null = null,
    high: Bound | null = null;
  let impossible = false;
  function accept(a: number, c: number, reason: string) {
    if (Math.abs(a) <= 1e-10) {
      if (c < -1e-7) impossible = true;
      return;
    }
    const x = { value: start - c / a, reason, source: base.s.source, d };
    if (a > 1e-10) {
      if (!low || x.value > low.value) low = x;
    } else if (a < -1e-10) {
      if (!high || x.value < high.value) high = x;
    }
  }
  for (const { slack, gradient: g, name } of limits) {
    const a = inner(g, direction),
      b = inner(g, basis.u),
      c = slack + inner(g, basis.origin) - pad;
    if (Math.abs(b) < 1e-11) accept(a, c, name);
    else
      (b > 0 ? lower : upper).push({
        a: a / Math.abs(b),
        c: c / Math.abs(b),
        name,
      });
  }
  for (const x of lower)
    for (const y of upper)
      accept(x.a + y.a, x.c + y.c, x.name + " + " + y.name);
  return { low: low as Bound | null, high: high as Bound | null, impossible };
}
export function dropChoice(q: Challenge, p: HeightPlan) {
  const data = sources.map((source) => {
    const base = measure(q, p, 0, source);
    const { limits } = planes(q, base);
    const deck: Limit = {
      slack: base.check.deckGap,
      gradient: base.build.cuts.map((_, i) => Number(i === 0)),
      name: "first hub below deck",
    };
    const necessary = [
      ...limits.filter(
        (v) => v.name.startsWith("cut ") || v.name.startsWith("window "),
      ),
      deck,
    ];
    return { base, limits, necessary };
  });
  function intersection(full: boolean, corner = false) {
    let low: Bound | null = null,
      high: Bound | null = null;
    for (const { base, limits, necessary } of data)
      for (const d of corners) {
        const face = base.check.centers[0].y;
        const shoulder: Limit = {
          slack: -0.75 - 1.5 - face,
          gradient: base.build.cuts.map((_, i) => Number(i === 0)),
          name: "first corner below deck",
        };
        const range = project(
          base,
          d,
          full ? limits : corner ? [...necessary, shoulder] : necessary,
          full ? 2e-7 : -1e-8,
        );
        if (!range) return null;
        if (
          range.impossible ||
          (range.low && range.high && range.low.value > range.high.value + 1e-7)
        )
          return { empty: true, low: range.low, high: range.high, one: true };
        if (range.low && (!low || low.value < range.low.value)) low = range.low;
        if (range.high && (!high || high.value > range.high.value))
          high = range.high;
      }
    return {
      one: false,
      empty: !!(low && high && low.value > high.value + 1e-7),
      low,
      high,
    };
  }
  const outer = intersection(false);
  if (outer?.empty) return { status: "conflict", outer, choice: null } as const;
  const profile = intersection(false, true);
  if (profile?.empty)
    return { status: "profile", outer: profile, choice: null } as const;
  const full = intersection(true);
  if (full?.low && full.high && full.low.value <= full.high.value) {
    const length = (full.low.value + full.high.value) / 2;
    const box = outletBox(q, p, true, length);
    if (box.status === "pinned")
      return { status: "verified", outer, choice: { length, box } } as const;
  }
  return { status: "open", outer, choice: null } as const;
}
