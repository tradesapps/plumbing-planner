import { type Choice, type Option } from "./compare";
import { fitEnds } from "./ends";
import { rankFits } from "./headings";
import { fixedBy, type Target, type Pose } from "./model";
import type { Session } from "./session";
import { type Refined } from "./refine";

export function atHeading(
  s: Session,
  t: Target,
  angle: Pose["angle"],
  yaw: number,
): Option {
  if (s.pose.trap === null || !Number.isFinite(yaw) || Math.abs(yaw) > 180)
    return {
      angle,
      reason: "Set a trap and enter an angle from −180° to 180°.",
    };
  if (fixedBy(s.locks, "trap") && yaw !== s.pose.trap)
    return { angle, reason: "A lock holds the trap heading." };
  return fitEnds({ ...s, pose: { ...s.pose, trap: yaw } }, t, angle);
}

export type Improved = Refined & {
  local: {
    previous: number | null;
    best: number | null;
    evaluations: number;
    limited: boolean;
  };
};
// Keep every previous fit. Search within each numerical interior using
// a short grid followed by a shrinking neighborhood around the best witness.
export function improve(s: Session, t: Target, report: Refined): Improved {
  const choices = [...report.choices];
  const previous = choices[0]?.margin ?? null;
  let evaluations = 0,
    limited = false;
  for (const b of report.refinement.bands) {
    if (b.state !== "interior") continue;
    let winner: Choice | undefined = report.choices.find(
      (c) =>
        c.angle === b.angle && c.pose.trap! >= b.lo && c.pose.trap! <= b.hi,
    );
    const seed = winner;
    function trial(yaw: number) {
      if (yaw < b.lo || yaw > b.hi) return;
      if (evaluations >= 2048) {
        limited = true;
        return;
      }
      evaluations++;
      const fit = atHeading(s, t, b.angle, yaw);
      if ("pose" in fit && (!winner || fit.margin > winner.margin))
        winner = fit;
    }
    const step = (b.hi - b.lo) / 16;
    for (let j = 0; j <= 16; j++) trial(b.lo + j * step);
    for (let h = step / 2; h >= 1e-7 && winner; h /= 2) {
      const center = winner.pose.trap!;
      trial(center - h);
      trial(center + h);
    }
    if (winner && winner !== seed) choices.push(winner);
    if (limited) break;
  }
  rankFits(choices, s.pose.trap!);
  return {
    ...report,
    choices,
    local: { previous, best: choices[0]?.margin ?? null, evaluations, limited },
  };
}
