import {
  allowance,
  doors,
  validate,
  type Hole,
  type Job,
  type Turn,
} from "./model";
import {
  arrangements,
  assemble,
  cone,
  span,
  type Limit,
  type Plan,
} from "./search";
import { replay } from "./replay";

import { extent, extremum } from "./ellipse";
type Range = { lo: number; hi: number };
export type Slide = Plan & {
  offsets: number[];
  headings: number[];
  floor: number;
  exception: boolean;
};
export function width(grade: number, hole: Hole, extra: number, outer = false) {
  const w = extent(grade, hole, extra);
  return outer ? w.outer : w.inner;
}
export function gap(grade: number, hole: Hole, offset: number, extra: number) {
  return hole.diameter / 2 - extremum(grade, offset, extra).upper;
}
export function directions(groups: Turn[][]) {
  let a = 0;
  return [
    0,
    ...groups.map((group) => {
      for (const t of group) a += t;
      return a;
    }),
  ];
}
function intersect(a: Range, b: Range): Range | undefined {
  const lo = Math.max(a.lo, b.lo),
    hi = Math.min(a.hi, b.hi);
  if (lo <= hi) return { lo, hi };
}

// Propagate every reachable interval, then work backwards to pick a path.
// The choice at one bore must also admit the already chosen downstream crossing.
export function travel(
  job: Job,
  groups: Turn[][],
  extra = allowance,
  outer = false,
  heading = directions(groups),
  widths = job.holes.map((h, i) => extent(job.grade, h, extra, heading[i + 1])),
) {
  const pts = doors(job);
  const reached: Range[] = [{ lo: 0, hi: 0 }],
    shifts: Range[] = [];
  for (const [i, word] of groups.entries()) {
    const { s, base, lo, hi } = cone(job, i, word, heading[i]);
    if (s < 0) return;
    const d = { lo: base + s * lo, hi: base + s * hi };
    const flex =
      i < job.holes.length ? widths[i][outer ? "outer" : "inner"] : 0;
    if (flex < 0) return;
    const center = pts[i + 1].z;
    const r = intersect(
      { lo: reached[i].lo + d.lo, hi: reached[i].hi + d.hi },
      { lo: center - flex, hi: center + flex },
    );
    if (!r) return;
    reached.push(r);
    shifts.push(d);
  }
  let z = job.end.z;
  const offsets: number[] = [];
  for (let i = job.holes.length - 1; i >= 0; i--) {
    const delta = shifts[i + 1],
      prev = reached[i + 1];
    const options = intersect(prev, {
      lo: z - delta.hi - 1e-12,
      hi: z - delta.lo + 1e-12,
    });
    if (!options) return;
    const center = job.holes[i].z;
    z =
      options.lo <= center && center <= options.hi
        ? center
        : (options.lo + options.hi) / 2;
    offsets.unshift(z - center);
  }
  return offsets;
}
export function replayAt(job: Job, offsets: number[]): Job {
  if (offsets.length !== job.holes.length || !offsets.every(Number.isFinite))
    throw Error("Expected one offset per crossing");
  return {
    ...job,
    holes: job.holes.map((hole, i) => ({ ...hole, z: hole.z + offsets[i] })),
  };
}
function build(
  job: Job,
  groups: Turn[][],
  offsets: number[],
  extra: number,
): Slide | undefined {
  const placed = replayAt(job, offsets);
  const heading = directions(groups);
  const lengths: number[][] = [];
  for (const [i, word] of groups.entries()) {
    const values = span(placed, i, word, heading[i]);
    if (!values) return;
    lengths.push(values);
  }
  const recipe = assemble(groups, lengths);
  const headings = heading.slice(1, -1);
  const trace = replay(placed, recipe, headings);
  const actual = trace.crossings.map((c, i) => c.z - job.holes[i].z);
  const floor = Math.min(
    ...job.holes.map(
      (h, i) =>
        h.diameter / 2 -
        extremum(job.grade, actual[i], extra, headings[i]).upper,
    ),
  );
  if (floor < 0) return;
  return {
    ...recipe,
    groups,
    exception: extra === 0,
    offsets: actual,
    headings,
    trace,
    floor,
    gap: Math.min(...trace.runs.map((r) => r.exposed)),
  };
}
export function slide(
  job: Job,
  { elbows, budget = Infinity }: Limit,
  extra = allowance,
  angular = false,
) {
  validate(job);
  if (
    !Number.isInteger(elbows) ||
    elbows < 0 ||
    elbows > 6 ||
    !(budget === Infinity || (Number.isInteger(budget) && budget >= 0)) ||
    !Number.isFinite(extra) ||
    extra < 0
  )
    throw Error("Invalid search limits");
  const plans: Slide[] = [];
  const bounds = job.holes.map((h) => [
    extent(job.grade, h, extra),
    angular ? extent(job.grade, h, extra, 22.5) : undefined,
  ]);
  let visited = 0,
    unresolved = 0,
    complete = true;
  outer: for (let k = 0; k <= elbows; k++) {
    for (const groups of arrangements(
      job.grade,
      job.holes.length + 1,
      k,
      angular,
    )) {
      if (visited === budget) {
        complete = false;
        break outer;
      }
      visited++;
      const heading = directions(groups);
      const widths = bounds.map(
        (pair, i) => pair[heading[i + 1] !== 0 ? 1 : 0]!,
      );
      const offsets = travel(job, groups, extra, false, heading, widths);
      if (!offsets) {
        if (travel(job, groups, extra, true, heading, widths)) unresolved++;
        continue;
      }
      try {
        const plan = build(job, groups, offsets, extra);
        if (plan) plans.push(plan);
        else unresolved++;
      } catch {
        unresolved++;
      }
    }
  }
  plans.sort(
    (a, b) =>
      a.turns.length - b.turns.length || b.floor - a.floor || b.gap - a.gap,
  );
  return { plans, visited, unresolved, complete };
}
