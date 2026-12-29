import { markedCuts } from "./marked-cuts";
import { saw } from "./saw";
import type { Session } from "./session";
import type { Target } from "./model";

export function compareErrors(
  s: Session,
  t: Target,
  position = 1 / 16,
  direction = 1,
  step = 1,
  division = 16,
  holdConnector = false,
  error = 0,
  first = 0.1,
  second = 0.1,
  limit = 16,
  budget = 32,
) {
  if (
    !Number.isInteger(limit) ||
    limit < 0 ||
    limit > 48 ||
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 128 ||
    ![error, first, second].every((n) => Number.isFinite(n) && n >= 0) ||
    Math.max(first, second) > 180
  )
    throw Error(
      "Use nonnegative errors, angles up to 180°, 0–48 plans and 0–128 angular checks.",
    );
  const plan = markedCuts(
    s,
    t,
    position,
    direction,
    step,
    division,
    holdConnector,
    true,
  );
  const choices = plan.choices.slice(0, limit).map((c, index) => {
    const r = saw(
      { ...s, pose: c.pose },
      t,
      error,
      holdConnector,
      position,
      direction,
      first,
      second,
      budget,
    );
    return {
      ...c,
      nominalRank: index + 1,
      status: r.status,
      upper: r.status === "covered" ? r.upper : undefined,
    };
  });
  const covered = choices.filter((c) => c.status === "covered").length;
  const unresolved = choices.filter((c) => c.status === "unresolved").length;
  const failed = choices.length - covered - unresolved;
  return {
    ...plan,
    error,
    first,
    second,
    limit,
    budget,
    covered,
    unresolved,
    failed,
    untested: plan.count - choices.length,
    choices,
  };
}
