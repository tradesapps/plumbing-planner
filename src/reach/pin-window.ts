import { Vector3 } from "three";
import { build, fixedBy } from "./model";
import { apply, type Session } from "./session";
import { finish, type FinishRequest } from "./finish";
import { twoGeometry } from "./two-cuts";
import { keptTurns } from "./kept-turns";
import { validateErrors } from "./two-error";
import { roots } from "./polynomial";

// Let L be the nominal length measured from the intersection and q the
// displacement from that intersection to the requested target. A corner
// (a,b) requires 2 q·u >= L + b + 2 a cos(angle) + K/(L+b).
// Thus the smallest maximum threshold gives ONE length for every legal
// turn, even after requiring a whole roll interval to remain legal.
export function pinWindow(
  s: Session,
  r: FinishRequest,
  prefer = s.pose.turn,
  denominator?: number,
) {
  if (!fixedBy(s.locks, "pipe") || fixedBy(s.locks, "last"))
    throw Error("Hold the connector and leave the last elbow loose.");
  const e = r.errors;
  validateErrors(e);
  const trial =
    s.pose.tail === null ? { ...s, pose: { ...s.pose, tail: 1 } } : s;
  const g = twoGeometry(trial, r.point, r),
    m = build(s.pose);
  const lo = g.U + e.outlet,
    hi = g.V - e.outlet;
  if (lo > hi + 1e-12)
    return {
      turns: [],
      failure: "No stock after saw error.",
      common: null,
      plan: null,
    };
  const q = new Vector3(...r.point).sub(m.last);
  const corners = [...new Set([-e.connector, e.connector])].flatMap((a) => {
    const k = q.clone().addScaledVector(m.v, -a).lengthSq() - r.tolerance ** 2;
    return [...new Set([-e.outlet, e.outlet])].map((b) => ({
      k,
      b,
      h: b + 2 * a * g.c,
    }));
  });
  const candidates = [lo, hi];
  for (const [i, x] of corners.entries()) {
    if (x.k >= 0) candidates.push(Math.sqrt(x.k) - x.b);
    for (const y of corners.slice(i + 1)) {
      // Clear the two positive denominators of a pairwise difference.
      const h = x.h - y.h;
      candidates.push(
        ...roots(
          [
            h * x.b * y.b + x.k * y.b - y.k * x.b,
            h * (x.b + y.b) + x.k - y.k,
            h,
          ],
          lo,
          hi,
        ),
      );
    }
  }
  const threshold = (l: number) =>
    Math.max(...corners.map((x) => l + x.h + x.k / (l + x.b)));
  if (denominator !== undefined) {
    if (![16, 32, 64, 128].includes(denominator))
      throw Error("Choose 16, 32, 64 or 128.");
    candidates.length = 0;
    const first = Math.max(
      Math.floor(0.75 * denominator) + 1,
      Math.ceil((lo - g.f - 1e-12) * denominator),
    );
    const last = Math.floor((hi - g.f + 1e-12) * denominator);
    for (let i = first; i <= last; i++) candidates.push(i / denominator + g.f);
    if (!candidates.length)
      return {
        turns: [],
        failure: "No tape marks within stock.",
        common: null,
        plan: null,
      };
  }
  const L = candidates
    .filter((x) => x >= lo - 1e-12 && x <= hi + 1e-12)
    .reduce((a, b) => (threshold(a) <= threshold(b) ? a : b));
  const common = denominator
    ? L - g.f
    : Math.max(r.minCut + e.outlet, Math.min(r.maxCut - e.outlet, L - g.f));
  const { turns, failure, best } = keptTurns(
    trial,
    r.point,
    r,
    m.cut,
    common,
    e,
    prefer,
  );
  if (!best) return { turns, failure, common: null, plan: null };
  const turn = best.pose.turn;
  const place = { type: "place" as const, change: { turn } },
    pin = {
      type: "lock" as const,
      part: "last" as const,
      state: "pin" as const,
    };
  const locked = apply(apply(s, place), pin);
  const after = finish(locked, r, common);
  if (!after.plan) throw Error("Selected roll did not replay at the last pin.");
  const replay = {
    start: s,
    commands: [place, pin, ...after.plan.replay.commands],
  };
  return {
    turns,
    failure: null,
    common,
    plan: {
      turn,
      locked,
      range: after.range,
      next: after.plan.next,
      worst: after.plan.worst,
      replay,
    },
  };
}
