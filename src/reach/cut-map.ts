import { prepareWindow } from "./cut-window";
import type { Plan } from "./lab-connector";
import type { Span } from "./segment";

// The plot samples the vertical slice at each displayed roll. Input
// positions are inverted in data coordinates, never interpolated from spans.
export function cutMap(plan: Plan, arc: Span) {
  const r = plan.replacement;
  if (
    !r ||
    r.status !== "verified" ||
    !r.intervals.some(([a, b]) => arc[0] === a && arc[1] === b)
  )
    throw Error("Choose an available connector interval.");
  const evaluate = prepareWindow(plan.source, plan.request);
  const [low, high] = arc;
  const n = low === high ? 1 : 81;
  const rows = Array.from({ length: n }, (_, i) => {
    const turn = i === n - 1 ? high : low + ((high - low) * i) / (n - 1);
    return { turn, span: evaluate(turn).interval };
  });
  const bounds = rows.flatMap((row) => row.span ?? []);
  if (!bounds.length) throw Error("No cut ranges resolved in this view.");
  const bottom = Math.min(...bounds),
    top = Math.max(...bounds);
  const width = high - low,
    height = top - bottom;
  function ratios(turn: number, cut: number) {
    return {
      x: width ? (turn - low) / width : 0.5,
      y: height ? (top - cut) / height : 0.5,
    };
  }
  function sample(x: number, y: number) {
    if (![x, y].every((a) => a >= 0 && a <= 1))
      throw Error("Choose a point inside the chart.");
    return {
      turn: x === 1 ? high : low + x * width,
      cut: y === 1 ? bottom : top - y * height,
    };
  }
  return {
    rows,
    evaluate,
    low,
    high,
    bottom,
    top,
    ratios,
    sample,
    aligned: r.cut,
  };
}
export type CutMap = ReturnType<typeof cutMap>;
