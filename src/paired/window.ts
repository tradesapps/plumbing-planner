import type { Placement } from "./assembly";
import { offsetGrade } from "./offset";
import { minGrade } from "../study/site";

// This interval concerns only the four exposed gaps on the opposed
// connection. All other work (body separation, pins, openings, outlets,
// replay) still applies. Floating point roots generate candidates only.
function diagonal(q: Placement) {
  const g = q.grade / 12;
  const vx = Math.sqrt(2305 / 2) / (48 + g);
  const vz = Math.sqrt(1 - (1 + g * g) * vx * vx);
  const advance = (16 * vx) / vz;
  const joint = (q.x - 5.375 * g + (1 + g * g) * advance) / (1 + g / 48);
  return { g, vx, vz, joint };
}
export function connectorWindow(a: Placement, b: Placement) {
  const { g, vx, vz, joint } = diagonal(a);
  const vy = -g * vx;
  // Heading of the intervening leg with fixed slope, directed across the bay.
  const pitch = Math.atan(offsetGrade / 12);
  const theta =
    Math.atan2(vz, vx) +
    Math.acos(
      (Math.SQRT1_2 + vy * Math.sin(pitch)) /
        (Math.cos(pitch) * Math.sqrt(1 - vy * vy)),
    );
  const wx = Math.cos(theta) * Math.cos(pitch),
    wz = Math.sin(theta) * Math.cos(pitch);
  const wy = -Math.sin(pitch);
  // Removing M*wz of transverse travel along v and inserting M*w
  // shifts the first wye upstream. M is cut + 3 inches.
  const gain =
    (((((1 + g * g) * wz * vx) / vz - wx + g * wy) / (1 + g / 48)) *
      Math.sqrt(2305)) /
    48;
  const initial = ((diagonal(b).joint - joint) * Math.sqrt(2305)) / 48 - 8;
  // Outer legs share remaining length. 3.25 + 1.5 + 1.5 + 4.625
  // center-to-stop distances plus four .75 socket insertions.
  const hi = (16 - 13.875 * vz) / wz - 3;
  const lo = Math.max(1.5, -initial / gain - 3);
  const k = wz / (2 * vz);
  if (!(
    gain > 0 &&
    lo <= hi &&
    hi <= 3.5 &&
    a.grade >= minGrade &&
    b.grade >= minGrade
  ))
    return null;
  // The shrinking outer gap intersects two increasing lines. The last
  // intersection maximizes the smallest of the four nominal gaps.
  const best = Math.min(
    hi,
    Math.max(
      lo,
      (k * hi + 1.5) / (k + 1),
      (k * hi - initial - 3 * gain) / (k + gain),
    ),
  );
  const gaps = (c: number) => ({
    connector: c - 1.5,
    outer: k * (hi - c),
    link: initial + gain * (c + 3),
  });
  const slack = (c: number) => Math.min(...Object.values(gaps(c)));
  const first = Math.ceil(16 * lo),
    last = Math.floor(16 * hi);
  const marks = [Math.floor(best * 16), Math.ceil(best * 16)]
    .filter((n) => n >= first && n <= last)
    .map((n) => n / 16)
    .sort((x, y) => slack(y) - slack(x));
  const tape = marks.length
    ? {
        first: first / 16,
        last: last / 16,
        count: last - first + 1,
        best: marks[0],
        gap: slack(marks[0]),
      }
    : null;
  return { lo, hi, best, tape, gaps: gaps(best), spare: slack(best) };
}

// A pair on B consumes the remaining main downstream of the last wye.
// Moving that wye by d increases the link by d and shortens the outlet
// by d. The finite outlet, not available transverse space, now limits M.
export function downstreamWindow(a: Placement, b: Placement) {
  if (Math.min(a.grade, b.grade) < minGrade || Math.max(a.grade, b.grade) > 0.5)
    return null;
  const { g, vx, vz, joint } = diagonal(b);
  const pitch = Math.atan(offsetGrade / 12),
    vy = -g * vx;
  const theta =
    Math.atan2(-vz, vx) +
    Math.acos(
      (Math.SQRT1_2 + vy * Math.sin(pitch)) /
        (Math.cos(pitch) * Math.sqrt(1 - vy * vy)),
    );
  const wx = Math.cos(pitch) * Math.cos(theta),
    wz = Math.cos(pitch) * Math.sin(theta);
  const gain =
    ((((1 + g * g) * wz * vx) / vz + wx + g * Math.sin(pitch)) *
      Math.sqrt(2305)) /
    (48 + g);
  const base = ((joint - diagonal(a).joint) * Math.sqrt(2305)) / 48 - 8;
  const tail = ((52 - joint) * Math.sqrt(2305)) / 48 - 2.375;
  const lo = Math.max(1.5, -base / gain - 3);
  const hi = Math.min(8, tail / gain - 3);
  if (!(gain > 0 && lo <= hi)) return null;
  const gaps = (c: number) => ({
    connector: c - 1.5,
    outer: ((16 + (c + 3) * wz) / vz - 13.875) / 2,
    link: base + gain * (c + 3),
    outlet: tail - gain * (c + 3),
  });
  const slack = (c: number) => Math.min(...Object.values(gaps(c)));
  // A minimum of affine functions attains its maximum at an endpoint
  // or a crossing. Test the nearest tape marks on both sides too.
  const candidates = [lo, hi],
    left = Object.values(gaps(lo)),
    right = Object.values(gaps(hi));
  for (let i = 0; i < left.length; i++)
    for (let j = 0; j < i; j++) {
      const l = left[i] - left[j],
        h = right[i] - right[j];
      if (l * h < 0) candidates.push(lo + ((hi - lo) * l) / (l - h));
    }
  const bySlack = (x: number, y: number) => slack(y) - slack(x);
  const best = candidates.sort(bySlack)[0];
  if (slack(best) < -1e-9) return null;
  const first = Math.ceil(16 * lo),
    last = Math.floor(16 * hi);
  const ticks = [Math.floor(best * 16), Math.ceil(best * 16)]
    .filter((n) => n >= first && n <= last)
    .map((n) => n / 16)
    .sort(bySlack);
  const tape = ticks.length
    ? {
        first: first / 16,
        last: last / 16,
        count: last - first + 1,
        best: ticks[0],
        gap: slack(ticks[0]),
      }
    : null;
  return { lo, hi, best, tape, gaps: gaps(best), spare: slack(best) };
}
