import { Vector3 } from "three";
import { minGrade } from "../study/site";
import type { Pin } from "./assembly";

export const modes = {
  literal: "Exact",
  low: "Low",
  mid: "Middle",
  high: "High",
} as const;
export type Mode = keyof typeof modes;
export type Reading = { run: number; drop: number; step: number; mode: Mode };
export const sample: Reading = {
  run: 3.25,
  drop: 0.125,
  step: 1 / 16,
  mode: "mid",
};

// A starts at (10,24,14). Project the vent point onto the pipe and
// subtract the tee stop. "drop" is positive downward, in inches.
export function armAt(grade: number) {
  const g = grade / 12,
    u = Math.hypot(1, g);
  const run = (6 - 48 * g) / (1 + g * g) - 35 / 32 / u;
  return { run, drop: g * run };
}
function input(r: Reading) {
  if (
    !r ||
    ![1 / 8, 1 / 16, 1 / 32, 1 / 64].includes(r.step) ||
    typeof r.mode !== "string" ||
    !Object.hasOwn(modes, r.mode) ||
    ![r.run, r.drop].every((v) => Number.isSafeInteger(v / r.step)) ||
    r.run < 1 ||
    r.run > 5 ||
    r.drop < 0 ||
    r.drop > 1
  )
    throw Error("Use tape marks with run 1–5″ and drop 0–1″.");
}
// run decreases with grade. drop increases over the allowed grades:
// d(g*run)/dg = (6-96g-6g²)/(1+g²)² - (35/32)/(1+g²)^(3/2) > 0.
// Keep the end on the compatible side of each bisection.
export function gradeBand(r: Reading) {
  input(r);
  let lo = minGrade,
    hi = 0.5;
  for (const k of ["run", "drop"] as const) {
    const sign = k === "run" ? -1 : 1;
    const f = (g: number) => sign * (armAt(g)[k] - r[k]);
    const e = r.step / 2;
    if (f(hi) < -e || f(lo) > e) return null;
    if (f(lo) < -e) {
      let l = lo,
        h = hi;
      for (let i = 0; i < 55; i++) {
        const m = (l + h) / 2;
        if (f(m) < -e) l = m;
        else h = m;
      }
      lo = h;
    }
    if (f(hi) > e) {
      let l = lo,
        h = hi;
      for (let i = 0; i < 55; i++) {
        const m = (l + h) / 2;
        if (f(m) > e) h = m;
        else l = m;
      }
      hi = l;
    }
  }
  return { lo, hi };
}

export function compatible(r: Reading, g: number) {
  const p = armAt(g);
  return (
    Math.max(Math.abs(p.run - r.run), Math.abs(p.drop - r.drop)) <=
    r.step / 2 + 1e-10
  );
}
// Temporary geometry for generating a hypothesis. Never put it in the
// user's list of pinned cuts. Existing pins still require exact replay.
export function interpretation(r: Reading, fixed?: number | null) {
  const band = gradeBand(r);
  const literal = (12 * r.drop) / r.run;
  const g =
    !band || r.mode === "literal"
      ? null
      : fixed != null &&
          compatible(r, fixed) &&
          fixed >= minGrade &&
          fixed <= 0.5
        ? fixed
        : r.mode === "low"
          ? band.lo
          : r.mode === "high"
            ? band.hi
            : (band.lo + band.hi) / 2;
  const p = g === null ? r : armAt(g);
  const target: Pin = {
    id: "A.arm",
    size: 2,
    a: new Vector3(10, 24, 14),
    z: new Vector3(10 + p.run, 24 - p.drop, 14),
  };
  return { band, grade: g, literal, run: p.run, drop: p.drop, target };
}
