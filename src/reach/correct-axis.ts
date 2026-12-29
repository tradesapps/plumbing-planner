import { retarget } from "./retarget";
import type { Session } from "./session";
import type { LabLimits } from "./lab-pair";

export type AxisSearch = {
  axisIndex: number;
  travel: number;
  resolution: number;
  budget: number;
  reuse: boolean;
};
type Node = { sign: number; lo: number; hi: number };
type Witness = {
  adjust: number;
  shift: number[];
  goal: number[];
  plan: NonNullable<ReturnType<typeof retarget>["plan"]>;
};

export function correctAxis(
  s: Session,
  limits: LabLimits,
  shift: number[],
  options: AxisSearch,
) {
  const { axisIndex, travel, resolution, budget, reuse } = options;
  if (![0, 1, 2].includes(axisIndex) || typeof reuse !== "boolean")
    throw Error("Choose X, Y or Z and specify reuse.");
  if (
    !Number.isFinite(travel) ||
    travel < 0 ||
    !Number.isFinite(resolution) ||
    resolution <= 0 ||
    !Number.isInteger(budget) ||
    budget < 1 ||
    budget > 4096
  )
    throw Error("Choose finite travel, positive resolution and 1–4096 trials.");
  if (
    !Array.isArray(shift) ||
    shift.length !== 3 ||
    !shift.every(Number.isFinite)
  )
    throw Error("Supply a finite XYZ shift.");
  let trials = 0,
    best: Witness | null = null;
  const pending: Node[] = [];
  const guard = 2e-9;
  // At any fixed permissible setting, a translation of size d changes
  // every tip distance by at most d. The maximum over errors and minimum
  // over these same settings preserve that bound. Axis and fall stay fixed.
  function sample(adjust: number) {
    const proposal = shift.map((x, i) => x + (i === axisIndex ? adjust : 0));
    const result = retarget(s, limits, proposal);
    trials++;
    const plan = result.plan;
    if (
      plan &&
      (!reuse || plan.keep) &&
      (!best || Math.abs(adjust) < Math.abs(best.adjust))
    )
      best = { adjust, shift: proposal, goal: result.goal.point, plan };
    const minimum = result.minimum;
    const candidate = reuse ? minimum.kept : minimum.best;
    return {
      exclude: candidate ? Math.max(0, candidate.shortfall - guard) : 0,
      reason: candidate
        ? null
        : (minimum.reason ?? "current outlet outside stock with uncertainty"),
    };
  }
  const initial = sample(0);
  function done(
    status:
      "bounded" | "excluded" | "blocked" | "budget exhausted" | "unresolved",
    lower: number | null,
    reason: string | null = null,
  ) {
    const distance = best ? Math.abs(best.adjust) : null;
    return {
      status,
      reason,
      trials,
      axisIndex,
      travel,
      resolution,
      reuse,
      lower,
      distance,
      uncertainty:
        distance !== null && lower !== null ? distance - lower : null,
      best,
    };
  }
  const retained = () => best as Witness | null;
  if (initial.reason) return done("blocked", null, initial.reason);
  if (retained()) return done("bounded", 0);
  if (initial.exclude > travel) return done("excluded", null);
  if (travel === 0) return done("unresolved", 0);
  for (const sign of [-1, 1]) {
    let hi = travel;
    if (trials < budget) {
      const edge = sample(sign * travel);
      hi -= edge.exclude;
    }
    if (hi >= initial.exclude) pending.push({ sign, lo: initial.exclude, hi });
  }
  let unresolved = Infinity;
  while (pending.length) {
    pending.sort((a, b) => b.lo - a.lo || a.hi - a.lo - (b.hi - b.lo));
    const { lo, hi, sign } = pending.pop()!;
    const witness = retained();
    const upper = witness ? Math.abs(witness.adjust) : Infinity;
    if (upper - Math.min(lo, unresolved) <= resolution)
      return done("bounded", Math.min(upper, lo, unresolved));
    if (lo >= upper) continue;
    if (trials >= budget)
      return done("budget exhausted", Math.min(lo, unresolved, upper));
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) {
      unresolved = Math.min(unresolved, lo);
      continue;
    }
    const { exclude } = sample(sign * mid);
    if (exclude > Math.max(mid - lo, hi - mid)) continue;
    // A narrow unknown interval can lie much closer than the current witness.
    // Stop by global distance gap above, or flag the numerical floor here.
    if (hi - lo <= guard) {
      unresolved = Math.min(unresolved, lo);
      continue;
    }
    if (mid - exclude >= lo) pending.push({ sign, lo, hi: mid - exclude });
    if (mid + exclude <= hi) pending.push({ sign, lo: mid + exclude, hi });
  }
  const witness = retained();
  if (witness) {
    const upper = Math.abs(witness.adjust),
      lower = Math.min(upper, unresolved);
    return done(upper - lower <= resolution ? "bounded" : "unresolved", lower);
  }
  return Number.isFinite(unresolved)
    ? done("unresolved", unresolved)
    : done("excluded", null);
}
