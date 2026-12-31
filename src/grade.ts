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
export function carryElevation(from: ElevationRange, to: ElevationRange, fallIn: number) {
  const maxEndY = from.high - fallIn;
  const shortfallIn = to.low - maxEndY;
  // Only absorb arithmetic roundoff at coincident limits, never a fitting tolerance.
  const roundoff = 16 * Number.EPSILON * Math.max(1, Math.abs(from.high), Math.abs(to.low), fallIn);
  if (shortfallIn > roundoff) return { ok: false, maxEndY, shortfallIn } as const;
  return { ok: true, low: to.low, high: Math.max(to.low, Math.min(to.high, maxEndY)) } as const;
}

/** Fixed endpoints. Only generated bends may move, and only in elevation. */
export function drainPath(points: Vec3[], requested: number, freeBends = false):
  | { ok: true; points: Vec3[] }
  | ({ ok: false } & GradeStop) {
  if (points.length < 2) return { ok: true, points };
  const slopeInPerFt = routingSlope(requested);
  const start = points[0].y;
  const end = points[points.length - 1].y;
  const ranges: ElevationRange[] = [{ low: start, high: start }];
  const falls: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const fall = Math.hypot(b.x - a.x, b.z - a.z) * slopeInPerFt / 12;
    const target = freeBends && i < points.length - 1
      ? { low: Math.min(start, end), high: start }
      : { low: b.y, high: b.y };
    const next = carryElevation(ranges[i - 1], target, fall);
    if (!next.ok) return { ...next, section: i };
    ranges.push(next);
    falls.push(fall);
  }
  if (!freeBends) return { ok: true, points };

  // Walk back from the fixed receiver. Prefer the original bend height
  // within the reachable interval that still supplies the next section.
  const placed = points.slice();
  for (let i = points.length - 2; i > 0; i--) {
    const low = Math.max(ranges[i].low, placed[i + 1].y + falls[i]);
    placed[i] = { ...points[i], y: Math.min(ranges[i].high, Math.max(low, points[i].y)) };
  }
  return { ok: true, points: placed };
}
