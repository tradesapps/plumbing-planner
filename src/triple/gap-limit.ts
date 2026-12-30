import { shoulder } from "./shoulder";
import { ordersFor } from "./overshoot";
import { type Challenge } from "./return-batch";
import { visible } from "./exposed";

export function testGap(q: Challenge, gap: number, limit = 4096) {
  if (!(gap >= 0 && gap <= 2)) throw Error("Use a target from 0 to 2 inches");
  const tested = [];
  for (const turns of ordersFor("all")) {
    const step = shoulder({ ...q, s: { ...q.s, turns } }, limit, gap);
    tested.push({ turns, status: step.status, boxes: step.proof.boxes });
    if (step.p) return { status: "witness", p: step.p, tested } as const;
  }
  return {
    status: tested.every((t) => t.status === "excluded") ? "excluded" : "open",
    p: null,
    tested,
  } as const;
}

// A confirmed lower end must be a replay. Only a complete exclusion
// can supply an upper bound. Stop at an undecided probe.
export function gapLimit(q: Challenge, steps = 8, limit = 4096) {
  if (!Number.isInteger(steps) || steps < 0 || steps > 16)
    throw Error("Check step count");
  const baseline = testGap(q, 0, limit);
  if (!baseline.p)
    return {
      status: baseline.status,
      lower: null,
      upper: baseline.status === "excluded" ? 0 : null,
      p: null,
      blocked: baseline,
      rounds: 0,
    } as const;
  let p = baseline.p,
    lower = visible(p),
    upper: number | null = null;
  let rounds = 0;
  for (const x of [0.25, 0.5, 1, 2]) {
    if (x <= lower) continue;
    const probe = testGap(q, x, limit);
    if (probe.status === "excluded") {
      upper = x;
      break;
    }
    if (!probe.p)
      return {
        status: "open",
        lower,
        upper,
        p,
        blocked: probe,
        rounds,
      } as const;
    lower = visible(probe.p);
    p = probe.p;
  }
  if (upper === null)
    return { status: "open", lower, upper, p, blocked: null, rounds } as const;
  for (; rounds < steps; rounds++) {
    const trial: number = (lower + upper) * 0.5;
    const v = testGap(q, trial, limit);
    if (v.p) {
      p = v.p;
      lower = visible(p);
    } else if (v.status === "excluded") upper = trial;
    else
      return { status: "open", lower, upper, p, blocked: v, rounds } as const;
  }
  return { status: "bounded", lower, upper, p, blocked: null, rounds } as const;
}
