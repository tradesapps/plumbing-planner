import {
  doors,
  face,
  fall,
  minGrade,
  rad,
  reserve,
  scale,
  seat,
  validate,
  type Job,
  type Recipe,
  type Turn,
} from "./model";
import { assess, replay, type Trace } from "./replay";

export type Plan = Recipe & { trace: Trace; groups: Turn[][]; gap: number };
export type Limit = { elbows: number; budget?: number };
export const choices: Turn[] = [-45, -22.5, 22.5, 45];

// The crossing divides a *continuous pipe*, not a fitting. Straight mode closes at
// every station. Every legal signed word is visited in order of total count.
export function* arrangements(
  grade: number,
  spans: number,
  count: number,
  angular = false,
): Generator<Turn[][]> {
  function* visit(
    prefix: Turn[][],
    word: Turn[],
    angle: number,
    left: number,
  ): Generator<Turn[][]> {
    if (angle === 0 || (angular && Math.abs(angle) === 22.5)) {
      if (prefix.length + 1 < spans)
        yield* visit([...prefix, word], [], angle, left);
      else if (left === 0 && angle === 0) yield [...prefix, word];
    }
    if (!left) return;
    for (const turn of choices) {
      const next = angle + turn;
      if (
        Math.abs(next) > 45 * (left - 1) ||
        Math.abs(next) >= 90 ||
        fall(next, grade) < minGrade
      )
        continue;
      yield* visit(prefix, [...word, turn], next, left - 1);
    }
  }
  yield* visit([], [], 0, count);
}

export function cone(job: Job, index: number, turns: Turn[], heading = 0) {
  const stations = doors(job),
    a = stations[index],
    b = stations[index + 1];
  let angle = heading,
    s = (b.x - a.x) * scale(job.grade),
    base = 0;
  const rays = Array.from({ length: turns.length + 1 }, (_, i) => {
    const start = turns[i - 1],
      end = turns[i];
    angle += start ?? 0;
    const u = Math.cos(angle * rad),
      v = Math.sin(angle * rad);
    const m =
      face(start) +
      face(end) +
      (i === 0 && index > 0 ? reserve : 0) +
      (i === turns.length && index < job.holes.length ? reserve : 0);
    s -= u * m;
    base += v * m;
    return { u, v, t: v / u, m };
  });
  const lo = Math.min(...rays.map((r) => r.t)),
    hi = Math.max(...rays.map((r) => r.t));
  return { s, base, lo, hi, rays };
}

export function span(job: Job, index: number, turns: Turn[], heading = 0) {
  const pts = doors(job),
    { base, lo, hi, rays, s: available } = cone(job, index, turns, heading);
  let z = pts[index + 1].z - pts[index].z - base,
    s = available;
  // Free runs span a cone. The two extreme slopes suffice. Maximize
  // the shortest extra length first so the witness avoids abutting hubs.
  const U = rays.reduce((sum, r) => sum + r.u, 0),
    V = rays.reduce((sum, r) => sum + r.v, 0);
  if (s < -1e-9 || z < s * lo - 1e-9 || z > s * hi + 1e-9) return;
  if (!turns.length) return [rays[0].m + s / rays[0].u];
  const extra = Math.max(
    0,
    Math.min(s / U, (z - s * lo) / (V - U * lo), (s * hi - z) / (U * hi - V)),
  );
  s -= extra * U;
  z -= extra * V;
  const left = (s * hi - z) / (hi - lo),
    right = (z - s * lo) / (hi - lo);
  const lowCount = rays.filter((r) => r.t === lo).length,
    highCount = rays.filter((r) => r.t === hi).length;
  return rays.map(
    (r) =>
      r.m +
      extra +
      (r.t === lo ? left / lowCount : r.t === hi ? right / highCount : 0) / r.u,
  );
}

export function assemble(groups: Turn[][], lengths: number[][]): Recipe {
  const turns = groups.flat(),
    centers: number[] = [];
  for (const [first, ...others] of lengths) {
    if (centers.length) centers[centers.length - 1] += first;
    else centers.push(first);
    centers.push(...others);
  }
  return {
    turns,
    cuts: centers.map((n, i) => n - seat(turns[i - 1]) - seat(turns[i])),
  };
}
export function search(job: Job, { elbows, budget = Infinity }: Limit) {
  validate(job);
  if (
    !Number.isInteger(elbows) ||
    elbows < 0 ||
    elbows > 6 ||
    !(budget === Infinity || (Number.isInteger(budget) && budget >= 0))
  )
    throw Error("Use 0–6 elbows and a nonnegative word budget");
  const plans: Plan[] = [],
    tested = Array<number>(elbows + 1).fill(0);
  let visited = 0,
    complete = true,
    uncertain = 0;
  outer: for (let k = 0; k <= elbows; k++) {
    for (const groups of arrangements(job.grade, job.holes.length + 1, k)) {
      if (visited === budget) {
        complete = false;
        break outer;
      }
      visited++;
      tested[k]++;
      const lengths: number[][] = [];
      for (const [i, word] of groups.entries()) {
        const values = span(job, i, word);
        if (!values) break;
        lengths.push(values);
      }
      if (lengths.length !== groups.length) continue;
      const recipe = assemble(groups, lengths);
      try {
        const trace = replay(job, recipe);
        plans.push({
          ...recipe,
          groups,
          trace,
          gap: Math.min(...trace.runs.map((r) => r.exposed)),
        });
      } catch {
        uncertain++;
      }
    }
  }
  plans.sort((a, b) => a.turns.length - b.turns.length || b.gap - a.gap);
  const stations = doors(job);
  const minimum =
    2 * stations.slice(1).filter((p, i) => p.z !== stations[i].z).length;
  const status = plans.length
    ? "found"
    : !complete
      ? "incomplete"
      : minimum > elbows
        ? "count-excluded"
        : "unresolved";
  return {
    status,
    plans,
    complete,
    visited,
    tested,
    uncertain,
    minimum,
    ...assess(job),
  };
}
