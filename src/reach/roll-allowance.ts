import { fallError } from "./fall-error";
import type { fallPairs } from "./fall-pairs";
import type { Session } from "./session";
import type { Limits } from "./fall-aim";
import { fixedBy } from "./model";

function probe(s: Session, minimum: number, limits: Limits, width: number) {
  const result = fallError(s, minimum, width, width, limits);
  const { connector, exit, end } = result;
  if (!connector.meets)
    return {
      width,
      state: "miss",
      reason: "connector",
      witness: connector,
    } as const;
  if (!exit.meets)
    return { width, state: "miss", reason: "exit", witness: exit } as const;
  if (end!.failure)
    return {
      width,
      state: "miss",
      reason:
        end!.failure.distance > limits.position ? "position" : "direction",
      witness: end!.failure,
    } as const;
  if (end!.status !== "covered") return { width, state: "unresolved" } as const;
  return {
    width,
    state: "covered",
    connector: connector.rate,
    exit: exit.rate,
    upper: end!.upper,
  } as const;
}
// Larger independent-error boxes contain every smaller box. Only actual
// failures reduce the upper bound. An unfinished check is neither a proof
// of failure nor permission to raise the lower bound.
export function rollAllowance(
  s: Session,
  minimum: number,
  limits: Limits,
  cap = 10,
  steps = 16,
  seed = 0,
) {
  if (
    !Number.isFinite(cap) ||
    cap < 0 ||
    cap > 180 ||
    !Number.isInteger(steps) ||
    steps < 0 ||
    steps > 32 ||
    !Number.isFinite(seed) ||
    seed < 0
  )
    throw Error("Choose a 0–180° cap and 0–32 refinements.");
  const held = fixedBy(s.locks, "last");
  const initial = probe(s, minimum, limits, 0);
  let lower = initial.state === "covered" ? initial : undefined;
  let failure = initial.state === "miss" ? initial : undefined;
  let unresolved: number | undefined;
  let refinements = 0;
  const check = (x: number) => {
    const r = probe(s, minimum, limits, x);
    if (r.state === "covered") lower = r;
    else if (r.state === "miss") failure = r;
    else unresolved = x;
  };
  if (initial.state === "unresolved") unresolved = 0;
  if (lower && !held && cap > 0) {
    if (seed > 0 && seed < cap) check(seed);
    if (!failure) check(cap);
    while (
      lower &&
      failure &&
      refinements < steps &&
      failure.width - lower.width > 1e-5
    ) {
      const mid = (lower.width + failure.width) / 2;
      refinements++;
      check(mid);
      if (mid === unresolved) break;
    }
  }
  const status = held
    ? "held"
    : failure?.width === 0
      ? "nominal miss"
      : lower?.width === cap
        ? "cap"
        : unresolved !== undefined
          ? "unresolved"
          : "bracket";
  return { status, cap, refinements, lower, failure, unresolved, held };
}

export function compareAllowance(
  s: Session,
  minimum: number,
  limits: Limits,
  pairs: ReturnType<typeof fallPairs>,
  first: number,
  second: number,
  cap = 10,
  steps = 16,
) {
  const seed =
    pairs.firstHeld && pairs.firstHeld !== "no lead"
      ? second
      : Math.min(first, second);
  const rows = pairs.choices.map((choice, i) => {
    const pose = { ...s.pose, roll: choice.roll, turn: choice.turn };
    return {
      rank: i + 1,
      choice,
      ...rollAllowance({ ...s, pose }, minimum, limits, cap, steps, seed),
    };
  });
  const leader =
    rows.length > 1
      ? rows.find(
          (r) =>
            r.lower &&
            !r.held &&
            rows.every(
              (other) =>
                other === r ||
                (other.failure && other.failure.width < r.lower!.width),
            ),
        )?.rank
      : undefined;
  return { listed: rows.length, verified: pairs.verified, leader, rows };
}
