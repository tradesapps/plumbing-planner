import { recoverCenter } from "./center-window";
import { fallMap } from "./fall-map";
import { fallAim, tryFallAim, type Limits } from "./fall-aim";
import { firstAt } from "./pair-map";
import type { Session } from "./session";
import type { Span } from "./segment";

// A sample is a fixed first roll, with continuous second-roll intervals.
// Reconstruct on the original session before applying: firstAt's pin is
// only a calculation constraint and must never enter the accepted locks.
export function matchedRow(
  s: Session,
  minimum: number,
  limits: Limits,
  roll: number,
) {
  const { range } = fallMap(s, minimum);
  const trial = firstAt(s, roll);
  if (!range || roll < range[0] || roll > range[1])
    throw Error("Select a first roll inside the fall range.");
  return fallAim(trial, minimum, limits);
}

export function matchedPair(
  s: Session,
  minimum: number,
  limits: Limits,
  roll: number,
  turn: number,
) {
  return tryFallAim(firstAt(s, roll), minimum, limits, turn);
}

export function matchedProbe(
  s: Session,
  minimum: number,
  limits: Limits,
  roll: number,
) {
  const { intervals, reason, connector } = matchedRow(s, minimum, limits, roll);
  const examples = intervals.map(([a, b]) => {
    const turn = (a + b) / 2;
    const { distance, degrees, exit } = matchedPair(
      s,
      minimum,
      limits,
      roll,
      turn,
    );
    return { turn, distance, degrees, exit };
  });
  return { roll, connector, intervals, reason, examples };
}

export function sampleRolls([lo, hi]: Span, steps = 180) {
  if (lo === hi) return [lo];
  return Array.from({ length: steps + 1 }, (_, i) =>
    i === 0 ? lo : i === steps ? hi : lo + ((hi - lo) * i) / steps,
  );
}

export function fallScan(s: Session, minimum: number, limits: Limits) {
  const map = fallMap(s, minimum);
  const { range } = map;
  const rolls = range ? sampleRolls(range) : [];
  const spacing = rolls.length < 2 ? 0 : (rolls.at(-1)! - rolls[0]) / 180;
  const accepted = s.pose.roll;
  const includeAccepted =
    !!range && accepted >= range[0] && accepted <= range[1];
  if (includeAccepted && !rolls.includes(accepted)) {
    rolls.push(accepted);
    rolls.sort((a, b) => a - b);
  }
  const rows = rolls.flatMap((roll) => {
    const { intervals } = matchedRow(s, minimum, limits, roll);
    return intervals.length ? [{ roll, intervals }] : [];
  });
  return {
    ...map,
    recovery: recoverCenter(s, minimum, limits),
    ...limits,
    spacing,
    includeAccepted,
    tested: rolls.length,
    unsampled: spacing > 0,
    rows,
  };
}
