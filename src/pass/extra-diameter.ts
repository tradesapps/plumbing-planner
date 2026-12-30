import { postRange } from "./post-range";
import { ventSite } from "./vent-choice";

// The allowance enlarges the pipe at the three bores only. The actual
// OD is unchanged at the crossing. Each lower drop rechecks its own
// crossing and final seat against the resulting candidate in locked().
export function keepDiameter(
  depth: number,
  limit = 2048,
  steps = 14,
  pitch = 0.25,
) {
  if (!(
    depth >= 1.55 &&
    depth <= 1.75 &&
    Number.isSafeInteger(steps) &&
    steps >= 0 &&
    steps <= 20
  ))
    throw Error("Outside diameter study");
  const site = ventSite(depth);
  let boxes = 0;
  const checks = [] as { extra: number; state: string }[];
  function check(extra: number) {
    const result = postRange(0, 0, false, limit, 0, false, {
      depth,
      pitch,
      extraDiameter: extra,
      accept(cut) {
        const t = site.trial(cut, 0, pitch);
        return (
          (t.status === "conditional" || t.status === "allowance") &&
          t.floor < depth - 1e-11
        );
      },
    });
    boxes += result.checked;
    checks.push({ extra, state: result.status });
    return result;
  }
  const full = check(0.125);
  if (full.witness)
    return {
      state: "full",
      low: 0.125,
      high: 0.125,
      cut: full.witness.cut,
      boxes,
      checks,
    } as const;
  const bare = check(0);
  if (!bare.witness)
    return {
      state: bare.status === "excluded" ? "excluded" : "unfinished",
      low: null,
      high: null,
      cut: null,
      boxes,
      checks,
    } as const;
  let low = 0,
    high = 0.125,
    cut = bare.witness.cut;
  for (let i = 0; i < steps; i++) {
    const mid = (high + low) / 2,
      r = check(mid);
    if (r.witness) {
      low = mid;
      cut = r.witness.cut;
    } else if (r.status === "excluded") high = mid;
    else break;
  }
  // A passing diameter remains a witness at smaller diameters. A failed
  // budget never narrows the upper bound. Do not export a relaxed fit.
  return {
    state: high < 0.125 ? "bounded" : "unfinished",
    low,
    high,
    cut,
    boxes,
    checks,
  } as const;
}
