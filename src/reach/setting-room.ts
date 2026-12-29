import { keptTurns } from "./kept-turns";
import { build } from "./model";
import type { Session } from "./session";
import type { TwoRequest } from "./two-cuts";
import type { Errors } from "./two-error";
import type { Span } from "./segment";

// Copy across the seam before choosing the component that contains the
// command. Never count room beyond a forbidden arc.
export function roomAround(turn: number, spans: Span[], reversed: boolean) {
  const pieces = [-360, 0, 360]
    .flatMap((shift) =>
      spans.map(([a, b]) => [a + shift - turn, b + shift - turn]),
    )
    .sort((a, b) => a[0] - b[0]);
  const runs: Span[] = [];
  for (const [a, b] of pieces) {
    const last = runs[runs.length - 1];
    if (last && a <= last[1] + 1e-10) last[1] = Math.max(last[1], b);
    else runs.push([a, b]);
  }
  const run = runs.find(([a, b]) => a <= 1e-10 && b >= -1e-10);
  if (!run) return null;
  const neg = Math.max(0, Math.min(-run[0], 180)),
    pos = Math.max(0, Math.min(run[1], 180));
  return { clockwise: reversed ? neg : pos, counter: reversed ? pos : neg };
}

export function settingRoom(
  s: Session,
  point: number[],
  request: TwoRequest,
  errors: Errors,
) {
  const model = build(s.pose);
  if (model.tailCut === null) return null;
  const result = keptTurns(s, point, request, model.cut, model.tailCut, errors);
  return roomAround(s.pose.turn, result.turns, s.pose.trap !== null);
}
