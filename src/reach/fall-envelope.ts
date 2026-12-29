import { leg, RAD } from "./model";
import { fallRange } from "./fall-range";
import { fallError } from "./fall-error";
import { setting } from "./setting";
import { recall, type Session } from "./session";
import type { Limits } from "./fall-aim";
import type { Span } from "./segment";

type Check = ReturnType<typeof setting>;
type Cell = { span: Span } & (
  | { state: "covered"; upper: NonNullable<Check["upper"]> }
  | { state: "excluded"; failure: NonNullable<Check["failure"]> }
  | { state: "unresolved" }
);
export function fallEnvelope(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits: Limits,
  budget = 256,
  resolution = 0.001,
) {
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 2048 ||
    !Number.isFinite(resolution) ||
    resolution < 1e-6 ||
    resolution > 360
  )
    throw Error("Use 0–2048 cells and a resolution from 0.000001° to 360°.");
  const target = recall(s);
  const nominal = fallRange(s, minimum, first, second, limits);
  const queue: Span[] = [...nominal.intervals],
    cells: Cell[] = [];
  const radius =
    (leg(s.pose.angle) + (s.pose.tail ?? 0)) * Math.sin(s.pose.angle * RAD);
  let tested = 0,
    boxes = 0;
  while (tested < queue.length && tested < budget) {
    const span = queue[tested++],
      [lo, hi] = span,
      h = (hi - lo) / 2;
    const trial = { ...s, pose: { ...s.pose, turn: (lo + hi) / 2 } };
    // Every possible perturbed setting is inside this enlarged box.
    const all = setting(
      trial,
      target,
      limits.position,
      limits.direction,
      nominal.first,
      Math.min(180, nominal.second + h),
      64,
    );
    boxes += all.tested;
    if (all.status === "covered") {
      cells.push({ span, state: "covered", upper: all.upper! });
      continue;
    }
    // Apply the same perturbations throughout this cell. Even shifting
    // the second setting by h cannot reduce this miss to within limits.
    const move = 2 * radius * Math.sin((h * RAD) / 2);
    const outside = setting(
      trial,
      target,
      limits.position + move + 1e-8,
      Math.min(180, limits.direction + h + 1e-7),
      nominal.first,
      nominal.second,
      16,
    );
    boxes += outside.tested;
    if (outside.failure) {
      cells.push({ span, state: "excluded", failure: outside.failure });
      continue;
    }
    if (hi - lo <= resolution) cells.push({ span, state: "unresolved" });
    else queue.push([lo, trial.pose.turn], [trial.pose.turn, hi]);
  }
  for (const span of queue.slice(tested))
    cells.push({ span, state: "unresolved" });
  cells.sort((x, y) => x.span[0] - y.span[0]);
  const widths = { covered: 0, excluded: 0, unresolved: 0 };
  const groups: Span[] = [];
  for (const {
    span: [lo, hi],
    state,
  } of cells) {
    widths[state] += hi - lo;
    if (state !== "covered") continue;
    const prior = groups.at(-1);
    if (prior && prior[1] === lo) prior[1] = hi;
    else groups.push([lo, hi]);
  }
  const choices = groups.map(([a, b]) => {
    const turn = (a + b) / 2;
    const replay = fallError(
      { ...s, pose: { ...s.pose, turn } },
      minimum,
      nominal.first,
      nominal.second,
      limits,
    );
    if (
      !replay.connector.meets ||
      !replay.exit.meets ||
      replay.end?.status === "miss"
    )
      throw Error("Coverage did not replay.");
    return { turn, exit: replay.exit, connector: replay.connector };
  });
  return {
    nominal,
    budget,
    resolution,
    tested,
    boxes,
    pending: queue.length - tested,
    widths,
    cells,
    groups,
    choices,
  };
}
