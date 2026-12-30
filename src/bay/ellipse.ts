import { halfWood, OD, scale, rad, type Hole } from "./model";

// Bound the farthest point of the pipe section at one wood face.
// For a unit vector n and D = diag(a,b), maximize |center + D n|².
// With lambda = b²+t, completing squares gives an upper bound for every
// t>0. It is tight when n = (lambda I - D²)^-1 D center has unit norm.
// The norm decreases strictly since the vertical drift is nonzero.
export function extremum(
  grade: number,
  lateral: number,
  extra: number,
  heading = 0,
) {
  // On a wood face the major axis is aligned with the pipe's YZ slope.
  // Resolve lateral motion into that frame. The more distant of the two
  // faces adds the absolute parallel projection to the through-wood drift.
  const dy = grade / 12,
    dz = scale(grade) * Math.abs(Math.tan(heading * rad)),
    slope = Math.hypot(dy, dz);
  const a = (OD + extra) / 2,
    b = a * Math.hypot(1, slope),
    u = (Math.abs(lateral) * dy) / slope,
    v = halfWood * slope + (Math.abs(lateral) * dz) / slope;
  const p = u * a,
    q = v * b,
    k = b * b - a * a;
  if (!u) return { upper: v + b, lower: v + b, nx: 0, ny: 1 };
  let lo = q,
    hi = Math.hypot(p, q);
  for (let step = 0; step < 48; step++) {
    const t = (lo + hi) / 2;
    if ((p / (k + t)) ** 2 + (q / t) ** 2 > 1) lo = t;
    else hi = t;
  }
  const t = hi,
    x = p / (k + t),
    y = q / t,
    len = Math.hypot(x, y);
  const nx = x / len,
    ny = y / len;
  const lower = Math.hypot(u + a * nx, v + b * ny);
  const upper = Math.sqrt(u * u + v * v + b * b + t + p * x + q * y);
  return { lower, upper, nx, ny };
}

// Guard numerical tangencies. A nonempty outer interval with no inner
// witness is reported separately, never turned into a field exclusion.
const guard = 1e-10;
export function extent(grade: number, h: Hole, extra: number, heading = 0) {
  const R = h.diameter / 2;
  const zero = extremum(grade, 0, extra, heading).upper;
  if (R < zero - guard) return { inner: -1, outer: -1 };
  let lo = 0,
    hi = R;
  for (let i = 0; i < 46; i++) {
    const mid = (lo + hi) / 2;
    if (extremum(grade, mid, extra, heading).upper > R) hi = mid;
    else lo = mid;
  }
  // Bracket near-tangent cases with a feasible inner offset and
  // a demonstrably protruding outer offset, expanding if needed.
  let margin = guard;
  for (let i = 0; i < 36; i++) {
    const inside = Math.max(0, lo - margin),
      outside = hi + margin;
    const ok = extremum(grade, inside, extra, heading).upper < R - guard;
    if (
      (ok || inside === 0) &&
      extremum(grade, outside, extra, heading).lower > R + guard
    ) {
      return { inner: ok ? inside : -1, outer: outside };
    }
    margin *= 2;
  }
  return { inner: -1, outer: R };
}
