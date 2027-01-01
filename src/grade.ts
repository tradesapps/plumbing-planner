import type { GradeStop, Vec3 } from "./types";

/** Lane 4 routing target. Profile-specific code relief is evaluated separately. */
export function routingSlope(requested: number): number {
  return Math.max(0.25, requested);
}

/** Inches above the datum, positive up. A pin has low === high. */
export interface ElevationRange {
  low: number;
  high: number;
}

/** A steeper drop is allowed, so only the incoming ceiling carries forward. */
export function carryElevation(
  from: ElevationRange,
  to: ElevationRange,
  fallIn: number,
) {
  const maxEndY = from.high - fallIn;
  const shortfallIn = to.low - maxEndY;
  // Only absorb arithmetic roundoff at coincident limits, never a fitting tolerance.
  const roundoff =
    16 *
    Number.EPSILON *
    Math.max(1, Math.abs(from.high), Math.abs(to.low), fallIn);
  if (shortfallIn > roundoff)
    return { ok: false, maxEndY, shortfallIn } as const;
  return {
    ok: true,
    low: to.low,
    high: Math.max(to.low, Math.min(to.high, maxEndY)),
  } as const;
}

/**
 * Each range is a real choice of centerline height at that vertex.
 * Survey uncertainty must be handled outside this solve, not as freedom.
 * Return each vertex's full projection onto the feasible set. Arbitrary
 * choices from different projections need not work together.
 */
export function elevationWindows(
  points: Vec3[],
  requested: number,
  allowed: ElevationRange[],
):
  | { ok: true; points: Vec3[]; windows: ElevationRange[] }
  | ({ ok: false } & GradeStop) {
  return place(points, routingSlope(requested), allowed);
}

function place(points: Vec3[], slope: number, allowed: ElevationRange[]) {
  if (
    points.length !== allowed.length ||
    !Number.isFinite(slope) ||
    allowed.some(
      ({ low, high }) =>
        !Number.isFinite(low) || !Number.isFinite(high) || low > high,
    ) ||
    points.some(({ x, y, z }) => ![x, y, z].every(Number.isFinite))
  ) {
    throw new Error(
      "Supply a finite point and an ordered elevation range at each vertex",
    );
  }

  const windows = allowed.map(({ low, high }) => ({ low, high }));
  const falls: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const fall = (Math.hypot(b.x - a.x, b.z - a.z) * slope) / 12;
    const next = carryElevation(windows[i - 1], windows[i], fall);
    if (!next.ok) return { ...next, section: i };
    windows[i].high = next.high;
    falls.push(fall);
  }

  // Propagate the minimum height needed to reach the receiver back upstream.
  // Pick one compatible path separately, preferring the supplied heights.
  const placed = points.slice();
  for (let i = points.length - 1; i >= 0; i--) {
    const window = windows[i];
    let low = window.low;
    if (i < points.length - 1) {
      window.low = Math.min(
        window.high,
        Math.max(low, windows[i + 1].low + falls[i]),
      );
      low = Math.max(window.low, placed[i + 1].y + falls[i]);
    }
    const y = Math.min(window.high, Math.max(low, points[i].y));
    if (y !== points[i].y) placed[i] = { ...points[i], y };
  }
  return { ok: true, points: placed, windows } as const;
}

/** Fixed endpoints. Only generated bends may move, and only in elevation. */
export function drainPath(
  points: Vec3[],
  requested: number,
  freeBends = false,
) {
  return place(points, routingSlope(requested), bounds(points, freeBends));
}

/** A second, review-only search for a 4″ UPC run. Normal budgets stay strict. */
export function conditionalDrainPath(
  points: Vec3[],
  requested: number,
  size: number,
  profile: string,
  freeBends = false,
) {
  if (
    size !== 4 ||
    profile !== "upc-wa" ||
    requested > 0.25 ||
    !(requested > 0)
  )
    return;
  return place(points, 0.125, bounds(points, freeBends));
}

function bounds(points: Vec3[], freeBends: boolean) {
  return points.map(({ y }, i) =>
    freeBends && i > 0 && i < points.length - 1
      ? {
          low: Math.min(points[0].y, points[points.length - 1].y),
          high: points[0].y,
        }
      : { low: y, high: y },
  );
}
