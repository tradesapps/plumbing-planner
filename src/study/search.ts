import { grades, preserve, type Hold, type Id } from "../wall/model";
import {
  build,
  faces,
  minGrade,
  stationRange,
  validate,
  type Site,
} from "./site";
import { exclude, verify } from "./proof";
import { replay } from "./replay";

// For each ordered pair of faces i,j the leftmost station allowed by i
// must not exceed the rightmost allowed by j. On this slope range the
// derivative in slope is (yi-yj) - D*g/sqrt(1+g²), always one sign
// because nonzero y differences are >=.75 while D*g <= 2.5/24.
// The projection is exact in real arithmetic. Use these numeric roots to
// generate witnesses only. Negative conclusions have a separate verifier.
export function gradeWindow(s: Site, reserve = true) {
  validate(s);
  const od = reserve ? 2.5 : 2.375;
  let lo = minGrade,
    hi = 0.5;
  for (const a of faces(s))
    for (const b of faces(s)) {
      const margin = (grade: number) =>
        s.diameter +
        b.x -
        a.x +
        ((a.y - b.y) * grade) / 12 -
        od * Math.hypot(1, grade / 12);
      const left = margin(lo),
        right = margin(hi);
      if (left < 0 && right < 0) return null;
      if (left >= 0 && right >= 0) continue;
      let l = lo,
        r = hi;
      for (let i = 0; i < 54; i++) {
        const mid = (l + r) / 2;
        if (margin(mid) >= 0 === left >= 0) l = mid;
        else r = mid;
      }
      if (left < 0) lo = r;
      else hi = l;
    }
  return { lo, hi };
}
export type Lock = { grade: number; station: number; pins: Hold[] };
export function lock(r: Candidate, ids: Id[]): Lock {
  return {
    grade: r.grade,
    station: r.station,
    pins: ids.map((id) => preserve(r.model.pipe[id])),
  };
}
export function inspect(
  s: Site,
  grade: number,
  station: number,
  held: Hold[] = [],
) {
  const model = build(s, grade, station, held);
  const check = replay(s, model.pipe, held);
  const margin = Math.min(...check.reserve),
    air = Math.min(...check.physical);
  const fall = model.pipe.branch.fall,
    shortfall = Math.max(0, 0.25 - fall);
  const warnings = check.errors.filter((e) => e !== "allowance");
  const hard = model.issues.filter((e) => !e.endsWith("below reserve"));
  const ok = model.ok && check.ok;
  // Only an allowance deficit without any other violation is a near miss.
  // The trial labels even a small loss of fall or clash separately.
  const status:
    | "fit"
    | "reserve"
    | "fall"
    | "axis"
    | "pinned"
    | "collision"
    | "hubs"
    | "unresolved" = ok
    ? "fit"
    : warnings.length === 0 && !hard.length && margin < 0 && air >= 0
      ? "reserve"
      : model.conflicts.length
        ? "pinned"
        : s.plumb
          ? "axis"
          : air < 0
            ? "collision"
            : model.parts.some((p) => p.gap < 0)
              ? "hubs"
              : shortfall > 1e-9
                ? "fall"
                : "unresolved";
  return {
    model,
    grade,
    station,
    check,
    margin,
    air,
    fall,
    shortfall,
    status,
    slack: Math.min(
      margin,
      model.profile.gap,
      ...model.parts.map((p) => p.gap),
    ),
    tight: model.profile.gap < 0.125,
  };
}
export type Candidate = ReturnType<typeof inspect>;
export function survey(s: Site, budget = 64, held?: Lock) {
  validate(s);
  if (!Number.isSafeInteger(budget) || budget < 0 || budget > 512)
    throw Error("Invalid probe limit");
  const window = gradeWindow(s),
    airWindow = gradeWindow(s, false);
  // #231-style comparison uses the same four grades on the study site.
  // Aim at the best-centered station even for eccentric holes.
  const baseline = grades.map((g) =>
    inspect(s, g, stationRange(s, g).mid, held?.pins),
  );
  const samples: Candidate[] = [];
  const tried = new Set<string>();
  let cutoff = false;
  function probe(g: number, x: number) {
    const key = g + "/" + x;
    if (tried.has(key)) return;
    tried.add(key);
    if (samples.length >= budget) {
      cutoff = true;
      return;
    }
    samples.push(inspect(s, g, x, held?.pins));
  }
  if (held?.pins.length) probe(held.grade, held.station);
  const targets: number[] = [];
  for (const w of [window, airWindow]) {
    if (!w) continue;
    targets.push((w.lo + w.hi) / 2, w.lo, w.hi);
  }
  targets.push(0.36, ...grades);
  for (const g of targets) probe(g, stationRange(s, g).mid);
  // Off-center stations can restore room for a socket or avoid a stud.
  for (const g of targets) {
    const range = stationRange(s, g);
    if (range.lo < range.hi) {
      for (const t of [0.1, 0.9, 0, 1])
        probe(g, range.lo + (range.hi - range.lo) * t);
    }
  }
  const candidates = samples
    .filter((v) => v.status === "fit")
    .sort(
      (a, b) =>
        Number(a.tight) - Number(b.tight) ||
        Number(a.slack < 1e-8 || a.fall < 0.25000001) -
          Number(b.slack < 1e-8 || b.fall < 0.25000001) ||
        b.slack - a.slack ||
        a.grade - b.grade,
    );
  const near = samples
    .filter((v) => v.status === "reserve")
    .sort((a, b) => b.margin - a.margin);
  const proof = exclude(s, true) ?? exclude(s);
  if (
    proof &&
    (!verify(s, proof) ||
      candidates.length ||
      baseline.some((b) => b.status === "fit") ||
      (proof.scope === "physical" && near.length))
  )
    throw Error("Conflicting evidence. Do not use the result.");
  const answer = candidates.length
    ? "found"
    : proof
      ? proof.scope === "physical"
        ? "excluded"
        : "allowance-only"
      : cutoff
        ? "cutoff"
        : "unresolved";
  const best =
    candidates[0] ??
    near[0] ??
    samples.find((r) => !r.model.conflicts.length && r.shortfall < 1e-9) ??
    samples[0];
  return {
    s,
    window,
    airWindow,
    baseline,
    samples,
    candidates,
    near,
    proof,
    answer,
    best,
    cutoff,
    budget,
  };
}
export type Survey = ReturnType<typeof survey>;
