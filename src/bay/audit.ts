import {
  add,
  bound,
  div,
  higher,
  lower,
  mul,
  one,
  ray,
  real,
  sqrt,
  square,
  sub,
  two,
  zero,
  type I,
} from "./bounds";
import { extent, extremum } from "./ellipse";
import { doors, validate, type Job, type Hole, type Turn } from "./model";
import type { Limit } from "./search";

// Independent rejection pass. The family is the 2-inch ABS catalog control,
// forward headings on a grade plane, grade >= 1/4, and optional ±22.5° heading at each
// station. Stricter than the real world, deliberately wider than discovery's
// floating-point predicates. Overlaps here are NOT witnesses.
export type Mode = "center" | "pipe" | "allowance";
type Reason = "grade" | "length" | "shift" | "bore";
const lip = (k: number) => real(!k ? 0 : Math.abs(k) === 2 ? 2.25 : 1.25);
const direction = Array.from({ length: 7 }, (_, i) => {
  const { x, z } = ray(i - 3);
  return { x, z, slope: div(z, x) };
});
const outerGrade = (g: I) => {
  const slope = div(g, real(12)),
    stretch = sqrt(add(one, square(slope)));
  // (g cos)^2 >= (1/4)^2 (cos² + h² sin²)
  const usable = direction.map(
    ({ x, z }) =>
      square(mul(g, x)).hi >=
      mul(real(0.0625), add(square(x), square(mul(stretch, z)))).lo,
  );
  return { slope, stretch, usable };
};
// Any point on the ellipse is a necessary bore check. Select a useful
// parameter with floats, then reconstitute a point on the actual ellipse
// by the rational circle parameterization. Even a bad guess only weakens
// rejection. No numerical estimate here can shrink the outer set.
export function aperture(
  job: Job,
  h: Hole,
  mode: Mode,
  diagonal = false,
): I | undefined {
  if (mode === "center") return real(h.z);
  const extra = mode === "pipe" ? 0 : 0.125;
  const g = outerGrade(real(job.grade)),
    R = mul(real(h.diameter), real(0.5));
  const small = real((2.375 + extra) / 2),
    large = mul(small, g.stretch);
  if (diagonal) {
    // The major-axis extremity on the worse face is a necessary
    // clearance check at ±22.5°. Its lateral component adds to |offset|.
    const vz = mul(g.stretch, direction[4].slope);
    const tilt = sqrt(add(square(g.slope), square(vz)));
    const length = add(
      mul(real(0.75), tilt),
      mul(small, sqrt(add(one, square(tilt)))),
    );
    if (length.lo > R.hi) return;
    const y = mul(length, div(g.slope, tilt)),
      z = mul(length, div(vz, tilt));
    const limit = sub(square(R), square(y));
    if (limit.hi < 0n) return;
    const delta = sub(sqrt(bound(0n, limit.hi)), z).hi;
    if (delta < 0n) return;
    return add(real(h.z), bound(-delta, delta));
  }
  const rise = mul(g.slope, real(0.75));
  if (add(large, rise).lo > R.hi) return;
  const guess = extent(job.grade, h, extra);
  const { nx, ny } = extremum(job.grade, Math.max(0, guess.outer), extra);
  const t = real(ny / (1 + nx)),
    denom = add(one, square(t));
  const x = div(sub(one, square(t)), denom),
    y = div(mul(two, t), denom);
  const limit = sub(square(R), square(add(rise, mul(large, y))));
  if (limit.hi < 0n) return;
  const radial = sub(sqrt(bound(0n, limit.hi)), mul(small, x));
  if (radial.hi < 0n) return;
  return add(real(h.z), bound(-radial.hi, radial.hi));
}

// Iterate all signed strings first. Partition at every nondecreasing list
// of permitted heading positions; repeated positions share a straight pipe.
export function* partitions(
  spans: number,
  size: number,
  angular = false,
): Generator<Turn[][]> {
  for (let code = 0; code < 4 ** size; code++) {
    let k = 0;
    const turns: Turn[] = [],
      index = [0];
    for (let i = 0; i < size; i++) {
      const a = ([-45, -22.5, 22.5, 45] as const)[(code >> (2 * i)) & 3];
      k += a / 22.5;
      if (Math.abs(k) >= 4) break;
      turns.push(a);
      if (k === 0 || (angular && Math.abs(k) === 1)) index.push(i + 1);
    }
    if (k || turns.length !== size) continue;
    function* split(prefix: Turn[][], start: number): Generator<Turn[][]> {
      if (prefix.length === spans - 1) {
        yield [...prefix, turns.slice(start)];
        return;
      }
      for (const j of index)
        if (j >= start) yield* split([...prefix, turns.slice(start, j)], j);
    }
    yield* split([], 0);
  }
}

export function inspector(job: Job, mode: Mode) {
  validate(job);
  const { stretch, usable } = outerGrade(real(job.grade));
  const pts = doors(job);
  const openings = [
    zero,
    ...job.holes.map((h) => aperture(job, h, mode)),
    real(job.end.z),
  ];
  const angled = job.holes.map((h) => aperture(job, h, mode, true));
  const cache = job.holes.map(() => new Map<string, I | Reason>());
  cache.push(new Map());
  function interval(i: number, turns: Turn[], initial: number): I | Reason {
    let k = initial,
      min = initial,
      max = initial;
    let available = mul(stretch, sub(real(pts[i + 1].x), real(pts[i].x))),
      lateral = zero;
    for (let j = 0; j <= turns.length; j++) {
      const before = (turns[j - 1] ?? 0) / 22.5,
        after = (turns[j] ?? 0) / 22.5;
      k += before;
      if (!usable[k + 3]) return "grade";
      const { x, z } = direction[k + 3];
      const a = before ? lip(before) : real(i > 0 ? 2.5 : 0);
      const b = after ? lip(after) : real(i < job.holes.length ? 2.5 : 0);
      available = sub(available, mul(add(a, b), x));
      lateral = add(lateral, mul(add(a, b), z));
      min = Math.min(min, k);
      max = Math.max(max, k);
    }
    if (available.hi < 0n) return "length";
    const range = bound(
      direction[min + 3].slope.lo,
      direction[max + 3].slope.hi,
    );
    return add(lateral, mul(bound(0n, available.hi), range));
  }
  return (groups: Turn[][]): Reason | "open" => {
    let position = zero,
      heading = 0;
    for (const [i, word] of groups.entries()) {
      const incoming = heading;
      for (const a of word) heading += a / 22.5;
      const next = heading === 0 ? openings[i + 1] : angled[i];
      if (!next) return "bore";
      const key = incoming + "/" + word.join(",");
      let shift = cache[i].get(key);
      if (!shift) {
        shift = interval(i, word, incoming);
        cache[i].set(key, shift);
      }
      if (typeof shift === "string") return shift;
      const moved = add(position, shift);
      const lo = higher(moved.lo, next.lo),
        hi = lower(moved.hi, next.hi);
      if (lo > hi) return "shift";
      position = bound(lo, hi);
    }
    return "open";
  };
}

export function audit(
  job: Job,
  { elbows, budget = Infinity }: Limit,
  mode: Mode,
  angular = false,
) {
  if (
    !Number.isInteger(elbows) ||
    elbows < 0 ||
    elbows > 6 ||
    !(budget === Infinity || (Number.isInteger(budget) && budget >= 0))
  )
    throw Error("Invalid audit limit");
  const inspect = inspector(job, mode);
  const rejects = { grade: 0, length: 0, shift: 0, bore: 0 };
  let visited = 0,
    complete = true;
  const open: Turn[][][] = [];
  outer: for (let k = 0; k <= elbows; k++) {
    for (const groups of partitions(job.holes.length + 1, k, angular)) {
      if (visited >= budget) {
        complete = false;
        break outer;
      }
      visited++;
      const status = inspect(groups);
      if (status === "open") open.push(groups);
      else rejects[status]++;
    }
  }
  return {
    mode,
    angular,
    visited,
    rejects,
    complete,
    open,
    excluded: complete && !open.length,
  };
}
