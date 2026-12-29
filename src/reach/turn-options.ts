import { wrap } from "./model";
import type { Span } from "./segment";
import type { combinedTurn } from "./combined-turn";

type Report = ReturnType<typeof combinedTurn>;
export function turnOptions(report: Report) {
  const arcs = report.intervals.slice();
  const first = arcs[0],
    last = arcs.at(-1);
  if (arcs.length > 1 && first[0] === -180 && last?.[1] === 180) {
    arcs.shift();
    arcs.pop();
    arcs.push([last[0], first[1] + 360]);
  }
  const width = ([a, b]: Span) => b - a;
  const wide = arcs.sort((a, b) => width(b) - width(a))[0];
  if (!report.best || !wide) return;
  const middle = (wide[0] + wide[1]) / 2;
  const center = middle > 180 ? wrap(middle) : middle;
  return {
    near: report.best.turn,
    center,
    delta: report.best.delta,
    centerDelta: wrap(center - report.preferred),
    width: width(wide),
    room: width(wide) / 2,
  };
}
