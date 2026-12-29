import type { Session } from "./session";
import type { EndChoice } from "./shared-connector";
import { sharedPieces } from "./shared-pieces";
import type { TwoRequest } from "./two-cuts";
import { validateErrors, type Errors } from "./two-error";

type Plan = NonNullable<ReturnType<typeof sharedPieces>["plan"]>;
export function sharedAllowance(
  s: Session,
  ends: EndChoice[],
  bounds: TwoRequest,
  errors: Errors,
  denominator: number | null,
) {
  validateErrors(errors);
  if (denominator !== null && ![16, 32, 64, 128].includes(denominator))
    throw Error("Choose 16, 32, 64, 128 or null for unrestricted cuts.");
  let calls = 0;
  function solve(turn: number): Plan | null {
    calls++;
    const fit = sharedPieces(s, ends, bounds, { ...errors, turn });
    if (denominator === null) return fit.plan;
    // Tape grids are nested. A coarser witness lives on all finer grids.
    const choice = fit.tape?.choice;
    return choice && choice.denominator <= denominator ? choice.witness : null;
  }
  let covered = errors.turn,
    plan = solve(covered);
  const report = (
    status: "minimum missed" | "bounded" | "full circle" | "unresolved",
    rejected: number | null,
    reason?: string,
  ) => ({
    status,
    denominator,
    minimum: errors.turn,
    covered: plan ? covered : null,
    rejected,
    calls,
    plan,
    reason,
  });
  if (!plan) return report("minimum missed", covered);
  if (covered === 180) return report("full circle", null);
  // Increasing uncertainty only removes valid commands. Keep a concrete
  // replay at the lower end, and never turn a numerical failure into a bound.
  let hi: number | null = null;
  try {
    const all = solve(180);
    if (all) {
      covered = 180;
      plan = all;
      return report("full circle", null);
    }
    hi = 180;
    while (hi - covered > 0.00001) {
      const mid: number = (covered + hi) / 2;
      const next = solve(mid);
      if (next) {
        covered = mid;
        plan = next;
      } else hi = mid;
    }
    return report("bounded", hi);
  } catch (err) {
    return report(
      "unresolved",
      hi,
      err instanceof Error ? err.message : "Could not reproduce a trial.",
    );
  }
}
