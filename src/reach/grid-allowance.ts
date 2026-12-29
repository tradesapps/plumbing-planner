import { fallPairs } from "./fall-pairs";
import { compareAllowance } from "./roll-allowance";
import type { Session } from "./session";
import type { Limits } from "./fall-aim";

export type GridRequest = {
  first: number;
  second: number;
  limits: Limits;
  lead?: number;
  connector?: number;
  minimum?: number;
  division?: number;
  budget?: number;
  refinePairs?: number;
  cap?: number;
  steps?: number;
};
// Only fully checked candidates enter the comparison. Unsettled eligibility
// and work left in either stage prevent a grid-wide claim.
export function gridAllowance(s: Session, request: GridRequest) {
  const {
    minimum = 0.25,
    first,
    second,
    limits,
    lead,
    connector,
    division = 16,
    budget = 100000,
    refinePairs = 128,
    cap = 10,
    steps = 16,
  } = request;
  if (
    !limits ||
    !Number.isInteger(refinePairs) ||
    refinePairs < 0 ||
    refinePairs > 512
  )
    throw Error(
      "Supply end limits and a comparison budget from 0 to 512 pairs.",
    );
  if (
    !Number.isFinite(cap) ||
    cap < 0 ||
    cap > 180 ||
    !Number.isInteger(steps) ||
    steps < 0 ||
    steps > 32
  )
    throw Error("Choose a 0–180° cap and 0–32 refinements.");
  const pairs = fallPairs(
    s,
    minimum,
    first,
    second,
    limits,
    lead,
    connector,
    division,
    budget,
    Math.max(1, refinePairs),
  );
  const { total, tested, pending, unresolved, rejected, verified } = pairs;
  const { rows, leader } = compareAllowance(
    s,
    minimum,
    limits,
    { ...pairs, choices: pairs.choices.slice(0, refinePairs) },
    first,
    second,
    cap,
    steps,
  );
  const unranked = verified - rows.length;
  const complete = !pending && !unresolved && !unranked;
  rows.sort(
    (a, b) =>
      (b.lower?.width ?? -1) - (a.lower?.width ?? -1) || a.rank - b.rank,
  );
  return {
    total,
    tested,
    pending,
    unresolved,
    rejected,
    verified,
    compared: rows.length,
    unranked,
    complete,
    cap,
    steps,
    leaderNominalRank: complete ? leader : undefined,
    capped: rows.filter((r) => r.status === "cap").length,
    unfinished: rows.filter((r) => r.status === "unresolved").length,
    bestKnown: rows[0]?.choice ?? pairs.choices[0],
    rows: rows.map(({ rank, ...row }, i) => ({
      ...row,
      nominalRank: rank,
      rank: i + 1,
    })),
  };
}
