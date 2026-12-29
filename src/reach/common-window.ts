import { Vector3 } from "three";
import { build, leg, DEPTH, RAD } from "./model";
import { type Session } from "./session";
import { type Span } from "./segment";
import { roots, sum, product as mul } from "./polynomial";
import { finishWindow, type FinishRequest } from "./finish";
import { rollCenter, sharedBend } from "./shared-bend";
import { intersect } from "./fall-band";
import { keptTurns } from "./kept-turns";
import { commonPlan } from "./shared-mark";

// Parameterize a short dial arc by t=tan((turn-origin)/2).
// At a limiting error corner the distance condition is a monic quadratic
// in x=cut-reference. Multiply by 1+t² to clear its denominator.
const D = [1, 0, 1];
const times = (p: number[], k: number) => p.map((x) => x * k);
function boundaries(
  s: Session,
  r: FinishRequest,
  origin: number,
  reference: number,
) {
  const m = build(s.pose),
    e = r.errors;
  const q = new Vector3(...r.point).sub(m.last);
  const dot = (angle: number) => build({ ...s.pose, turn: angle }).axis.dot(q);
  const middle = (dot(0) + dot(180)) / 2;
  // Minimum over a roll-error arc occurs at an edge or at the
  // stationary low point. Extra events are harmless after replay.
  const projections = [
    times(D, middle - Math.hypot(dot(0) - middle, dot(90) - middle)),
  ];
  for (const delta of new Set([-e.turn, e.turn])) {
    const a = origin + delta;
    projections.push([dot(a), dot(a + 90) - dot(a - 90), dot(a + 180)]);
  }
  const curves = [];
  for (const a of new Set([-e.connector, e.connector])) {
    const k = q.clone().addScaledVector(m.v, -a).lengthSq() - r.tolerance ** 2;
    for (const b of new Set([-e.outlet, e.outlet])) {
      const l = reference + leg(s.pose.angle) - DEPTH + b;
      for (const proj of projections) {
        const w = sum(proj, D, -a * Math.cos(s.pose.angle * RAD));
        curves.push({
          p: times(sum(times(D, l), w, -1), 2),
          q: sum(times(D, l * l + k), w, -2 * l),
        });
      }
    }
  }
  return curves;
}
function events(
  s: Session,
  ends: FinishRequest[],
  a: number,
  b: number,
  stock: Span,
) {
  const center = (a + b) / 2,
    radius = Math.tan(((b - a) * RAD) / 4);
  const reference = stock[0] + (stock[1] - stock[0]) / 2;
  const [A, B] = ends.map((r) => boundaries(s, r, center, reference));
  const stops = new Set([a, b]);
  const add = (p: number[]) => {
    const scale = Math.max(...p.map(Math.abs));
    if (!scale) return;
    for (const t of roots(
      p.map((x) => x / scale),
      -radius,
      radius,
    ))
      stops.add(Math.max(a, Math.min(b, center + (2 * Math.atan(t)) / RAD)));
  };
  for (const x of [...A, ...B])
    for (const v of stock) {
      const c = v - reference;
      add(sum(sum(x.q, x.p, c), D, c * c));
    }
  // Subtract Dx²+px+q=0 for two active constraints, then substitute
  // x=-deltaQ/deltaP. Retain coincident linear terms separately.
  for (const x of A)
    for (const y of B) {
      const p = sum(x.p, y.p, -1),
        q = sum(x.q, y.q, -1);
      add(p);
      add(sum(mul(D, mul(q, q)), mul(p, sum(mul(x.q, p), mul(x.p, q), -1))));
    }
  return [...stops].sort((x, y) => x - y);
}
export function commonCutAt(
  s: Session,
  ends: FinishRequest[],
  turn: number,
): Span | null {
  const fixed: Session = {
    ...s,
    pose: { ...s.pose, turn },
    locks: { ...s.locks, last: "pin" },
  };
  const [a, b] = ends.map((r) => finishWindow(fixed, r).span);
  if (!a || !b) return null;
  const lo = Math.max(a[0], b[0]),
    hi = Math.min(a[1], b[1]);
  if (lo > hi + 1e-12) return null;
  return lo > hi ? [(lo + hi) / 2, (lo + hi) / 2] : [lo, hi];
}
export function commonWindow(
  s: Session,
  ends: FinishRequest[],
  prefer?: number,
) {
  if (
    prefer !== undefined &&
    (!Number.isFinite(prefer) || Math.abs(prefer) > 180)
  )
    throw Error("Use a preferred angle from −180° to 180°.");
  const bend = sharedBend(s, ends);
  const stock: Span = [
    Math.max(...ends.map((r) => r.minCut + r.errors.outlet)),
    Math.min(...ends.map((r) => r.maxCut - r.errors.outlet)),
  ];
  const turns: Span[] = [];
  const include = (a: number, b: number) => {
    const prev = turns.at(-1);
    if (prev && prev[1] >= a) prev[1] = Math.max(prev[1], b);
    else turns.push([a, b]);
  };
  const at = (angle: number) => commonCutAt(s, ends, angle);
  // Each individual slice is already nonempty within these arcs.
  // Its overlap can only start or end at a shared boundary or stock face.
  if (stock[0] <= stock[1] + 1e-12)
    for (const [x, y] of bend.turns.slice().sort(([a], [b]) => a - b)) {
      const n = Math.max(1, Math.ceil((y - x) / 90));
      for (let j = 0; j < n; j++) {
        const stops = events(
          s,
          ends,
          x + (j * (y - x)) / n,
          j === n - 1 ? y : x + ((j + 1) * (y - x)) / n,
          stock,
        );
        for (const [i, t] of stops.entries()) {
          if (at(t)) include(t, t);
          const next = stops[i + 1];
          if (next > t && at((t + next) / 2)) include(t, next);
        }
      }
    }
  const center = rollCenter(turns);
  const base = { turns, bendTurns: bend.turns, windows: bend.windows };
  if (!center)
    return {
      ...base,
      failure: bend.failure ?? "No overlapping cut windows found.",
      plan: null,
    };
  const turn =
    prefer !== undefined && turns.some(([a, b]) => a <= prefer && prefer <= b)
      ? prefer
      : center.turn;
  const span = at(turn);
  if (!span) throw Error("Could not reproduce the common window.");
  const cut = (span[0] + span[1]) / 2;
  const trial =
    s.pose.tail === null ? { ...s, pose: { ...s.pose, tail: 1 } } : s;
  const [a, b] = ends.map(
    (r) =>
      keptTurns(trial, r.point, r, build(s.pose).cut, cut, r.errors, turn)
        .turns,
  );
  const fixed = intersect(a, b);
  const arcs = fixed.map(([lo, hi]) => [lo, hi]);
  if (arcs[0]?.[0] === -180 && arcs.at(-1)?.[1] === 180) {
    if (arcs.length === 1) arcs[0] = [-540, 540];
    else {
      const start = arcs.pop()![0],
        end = arcs.shift()![1];
      arcs.push([start, end + 360], [start - 360, end]);
    }
  }
  const [l, h] = arcs.find(
    ([x, y]) => x <= turn + 1e-9 && y >= turn - 1e-9,
  ) ?? [NaN, NaN];
  if (!Number.isFinite(l))
    throw Error("The proposed cut missed its dial interval.");
  const room = Math.max(0, Math.min(180, turn - l, h - turn));
  return {
    ...base,
    failure: null,
    plan: { ...commonPlan(s, ends, turn, cut, room), span, fixed },
  };
}
