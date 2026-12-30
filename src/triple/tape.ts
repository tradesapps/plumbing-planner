import type { Option3 } from "./catalog";
import { instructions, reconstruct, type Build } from "./check";
import { directions, picture, stop, type Scheme, type Branch } from "./mixed";
import { separation } from "./interference";

export function rounded(s: Scheme, build: Build, step: number, degree: number) {
  const tick = (x: number, delta: number) =>
    delta === 0 ? x : Math.round(x / delta) * delta;
  const cuts = build.cuts.map((v) => tick(v, step)),
    rolls = build.rolls.map((v) => tick(v, degree));
  const result = reconstruct(s, { rolls, cuts });
  const exit = result.axes.at(-1)!;
  const grade = (-12 * exit.y) / Math.hypot(exit.x, exit.z);
  const angle =
    (2 * Math.asin(Math.min(1, result.direction / 2)) * 180) / Math.PI;
  return {
    cuts,
    rolls,
    grade,
    angle,
    error: result.error,
    agrees: result.agrees,
    passesFall: result.grade,
  };
}
// The two connectors fix the center distances d and e. For each
// branch of the cone intersection, X is the only remaining residual.
// A missed sign change is not a proof. Replay every reported witness.
export function recut(s: Scheme, L: number, M: number, step = 0.5) {
  if (
    ![L, M, step].every(Number.isFinite) ||
    L < 0 ||
    M < 0 ||
    step < 0.05 ||
    step > 5
  )
    throw Error("Check cuts and angular step.");
  if (L < 1.5 || M < 1.5)
    return { status: "short" as const, plans: [] as Option3[], roots: 0 };
  const [A, B, C] = s.turns.map((t) => stop(t, s.source));
  const d = A + B + L,
    e = B + C + M;
  const err = (p: Branch) => p.u.x * d + p.v.x * e + s.x - s.end.x;
  const plans: Option3[] = [];
  const roots: Branch[] = [];
  function record(b: Branch) {
    if (
      Math.abs(err(b)) > 1e-10 ||
      roots.some(
        (k) => k.u.distanceTo(b.u) < 1e-8 && k.v.distanceTo(b.v) < 1e-8,
      )
    )
      return;
    roots.push(b);
    const p = picture(s, b, d, e);
    const build = instructions(p);
    build.cuts[1] = L;
    build.cuts[2] = M;
    const check = reconstruct(s, build);
    if (!check.agrees) return;
    const clearance = separation(check);
    if (clearance.separate)
      plans.push({ s, build, check, clearance, sign: b.sign, roll: b.roll });
  }
  function refine(left: Branch, right: Branch) {
    if (err(left) * err(right) >= 0) return;
    for (let i = 0; i < 56; i++) {
      const mid = directions(s, (left.roll + right.roll) / 2).find(
        (k) => k.sign === left.sign,
      );
      if (!mid) return;
      const v = err(mid);
      if (Math.abs(v) < 1e-13) {
        record(mid);
        return;
      }
      if (err(left) * v < 0) right = mid;
      else left = mid;
    }
    record(left);
    record(right);
  }
  let prev: Branch[] = [];
  const count = Math.ceil(360 / step);
  for (let i = 0; i <= count; i++) {
    const now = directions(s, -180 + (360 * i) / count);
    for (const next of now) {
      if (Math.abs(err(next)) <= 1e-10) record(next);
      const prior = prev.find((k) => k.sign === next.sign);
      if (prior) refine(prior, next);
    }
    prev = now;
  }
  const metric = (t: Option3) => Math.min(t.clearance.margin, t.check.margin);
  plans.sort((a, b) => metric(b) - metric(a));
  return {
    status: plans.length ? ("recovered" as const) : ("unresolved" as const),
    plans,
    roots: roots.length,
  };
}
export function onTape(k: Option3, step: number) {
  if (!(step > 0 && step <= 1)) throw Error("Select a tape division");
  const [, first, second] = k.build.cuts.map(
    (v) => Math.round(v / step) * step,
  );
  const result = recut(k.s, first, second);
  return { first, second, ...result };
}
