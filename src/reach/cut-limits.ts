import type { Placement } from "./three-cuts";
const pieces = ["inlet", "connector", "outlet"] as const;
type Piece = (typeof pieces)[number];
export type CutLimits = Partial<Record<Piece, { min?: number; max?: number }>>;
export type Shortfall = {
  piece: Piece;
  needed: number;
  limit: number;
  bound: "min" | "max";
  spare: number;
};
export function checkLimits(limits: CutLimits) {
  if (
    !limits ||
    typeof limits !== "object" ||
    Array.isArray(limits) ||
    Object.keys(limits).some((k) => !pieces.includes(k as Piece))
  )
    throw Error("Use inlet, connector and outlet cut limits.");
  for (const piece of pieces) {
    const r = limits[piece];
    if (r === undefined) continue;
    if (
      !r ||
      typeof r !== "object" ||
      Array.isArray(r) ||
      Object.keys(r).some((k) => k !== "min" && k !== "max") ||
      [r.min, r.max].some(
        (v) => v !== undefined && (!Number.isFinite(v) || v < 0),
      ) ||
      (r.min ?? 0) > (r.max ?? Infinity)
    )
      throw Error("Invalid " + piece + " cut range.");
  }
  return limits;
}
export function margins(p: Placement, limits: CutLimits) {
  const cuts = {
    inlet: p.leadCut,
    connector: p.connectorCut,
    outlet: p.tailCut,
  };
  const results: Shortfall[] = [];
  for (const piece of pieces)
    for (const bound of ["min", "max"] as const) {
      const limit = limits[piece]?.[bound],
        needed = cuts[piece];
      if (limit !== undefined)
        results.push({
          piece,
          needed,
          limit,
          bound,
          spare: bound === "max" ? limit - needed : needed - limit,
        });
    }
  return results;
}
export function restrictedSlide(
  span: {
    min: number;
    max: number;
    connectorPerInlet: number;
    tailPerInlet: number;
    midpoint: Placement;
  },
  limits: CutLimits,
) {
  const rates = {
    inlet: 1,
    connector: span.connectorPerInlet,
    outlet: span.tailPerInlet,
  };
  let lo = span.min,
    hi = span.max;
  for (const m of margins(span.midpoint, limits)) {
    const rate = rates[m.piece];
    if (rate === 0) {
      if (m.spare < -1e-8) return;
      continue;
    }
    const bound = span.midpoint.leadCut + (m.limit - m.needed) / rate;
    if (rate > 0 === (m.bound === "min")) lo = Math.max(lo, bound);
    else hi = Math.min(hi, bound);
  }
  if (lo > hi + 1e-9) return;
  if (lo > hi) lo = hi = Math.max(span.min, Math.min(span.max, (lo + hi) / 2));
  return { min: lo, max: hi };
}
