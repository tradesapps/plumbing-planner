import { fixedBy, wrap, type Target } from "./model";
import { firstAt } from "./pair-map";
import { aim, residual } from "./aim";
import type { Session } from "./session";

type Mark = {
  roll: number;
  turn: number;
  rank: number;
  distance: number;
  degrees: number;
  fraction: number;
};
export function markedPairs(
  s: Session,
  t: Target,
  position = 1 / 16,
  direction = 1,
  step = 1,
) {
  if (![1, 5, 15].includes(step)) throw Error("Choose 1°, 5° or 15° marks.");
  const firstHeld = fixedBy(s.locks, "first"),
    lastHeld = fixedBy(s.locks, "last");
  const choices: Mark[] = [];
  let count = 0;
  const compare = (a: Mark, b: Mark) =>
    a.fraction - b.fraction ||
    a.distance - b.distance ||
    a.degrees - b.degrees ||
    a.roll - b.roll ||
    a.turn - b.turn;
  const rows = firstHeld
    ? [s.pose.roll]
    : Array.from({ length: 360 / step }, (_, i) => i * step - 180);
  for (const roll of rows) {
    const trial = firstAt(s, roll);
    const report = aim(trial, t, position, direction);
    const seen = new Set<number>();
    for (const [j, c] of report.choices.entries()) {
      const start = Math.ceil((c.span[0] - 1e-10) / step);
      const end = Math.floor((c.span[1] + 1e-10) / step);
      for (let k = start; k <= end; k++) {
        const turn = k * step;
        if (seen.has(wrap(turn))) continue;
        // A mark can be just inside the interval's numerical edge. Require
        // the same forward replay and residual checks as interactive Apply.
        const r = residual({ ...trial.pose, turn }, t);
        if (r.distance > position + 1e-9 || r.degrees > direction + 1e-8)
          continue;
        seen.add(wrap(turn));
        count++;
        const fraction = Math.max(
          position ? r.distance / position : 0,
          direction ? r.degrees / direction : 0,
        );
        const mark = {
          roll,
          turn,
          rank: j + 1,
          distance: r.distance,
          degrees: r.degrees,
          fraction,
        };
        if (choices.length < 6 || compare(mark, choices[5]) < 0) {
          choices.push(mark);
          choices.sort(compare);
          if (choices.length > 6) choices.pop();
        }
      }
    }
  }
  return {
    step,
    position,
    direction,
    firstHeld,
    lastHeld,
    firstRows: rows.length,
    count,
    choices,
  };
}
