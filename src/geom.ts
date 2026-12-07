import type { Box, Nominal, Vec3 } from "./types";

export function v(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function mul(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function len(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

export function dist(a: Vec3, b: Vec3): number {
  return len(sub(a, b));
}

export function norm(a: Vec3): Vec3 {
  const L = len(a);
  if (L < 1e-9) return { x: 0, y: 0, z: 0 };
  return mul(a, 1 / L);
}

export function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return add(a, mul(sub(b, a), t));
}

export function near(a: number, b: number, tol = 1e-6): boolean {
  return Math.abs(a - b) <= tol;
}

/** Angle between two direction vectors, in degrees, 0–180. */
export function angleDeg(a: Vec3, b: Vec3): number {
  const na = norm(a);
  const nb = norm(b);
  const c = Math.min(1, Math.max(-1, dot(na, nb)));
  return (Math.acos(c) * 180) / Math.PI;
}

/** Vertical when the rise is steeper than 45° from horizontal. A flat 45° offset stays horizontal. */
export function isVertical(direction: Vec3): boolean {
  const horizontal = Math.hypot(direction.x, direction.z);
  return Math.abs(direction.y) > horizontal + 1e-6;
}

export function box(min: Vec3, max: Vec3): Box {
  return {
    min: {
      x: Math.min(min.x, max.x),
      y: Math.min(min.y, max.y),
      z: Math.min(min.z, max.z),
    },
    max: {
      x: Math.max(min.x, max.x),
      y: Math.max(min.y, max.y),
      z: Math.max(min.z, max.z),
    },
  };
}

export function boxCenter(b: Box): Vec3 {
  return {
    x: (b.min.x + b.max.x) / 2,
    y: (b.min.y + b.max.y) / 2,
    z: (b.min.z + b.max.z) / 2,
  };
}

export function boxSize(b: Box): Vec3 {
  return { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z };
}

export interface SegmentHit {
  tEnter: number;
  tExit: number;
  enter: Vec3;
  exit: Vec3;
  mid: Vec3;
}

/**
 * Axis-aligned slab intersection. Returns the chord of the segment inside the box.
 * A tangent graze shorter than `minChord` is ignored.
 */
export function segmentBox(a: Vec3, b: Vec3, target: Box, minChord = 0.05): SegmentHit | null {
  const d = sub(b, a);
  let t0 = 0;
  let t1 = 1;
  const dims: (keyof Vec3)[] = ["x", "y", "z"];
  for (const k of dims) {
    const origin = a[k];
    const delta = d[k];
    const min = target.min[k];
    const max = target.max[k];
    if (Math.abs(delta) < 1e-12) {
      if (origin < min || origin > max) return null;
      continue;
    }
    let ta = (min - origin) / delta;
    let tb = (max - origin) / delta;
    if (ta > tb) {
      const s = ta;
      ta = tb;
      tb = s;
    }
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  const enter = lerp(a, b, t0);
  const exit = lerp(a, b, t1);
  if (dist(enter, exit) < minChord) return null;
  return { tEnter: t0, tExit: t1, enter, exit, mid: lerp(enter, exit, 0.5) };
}

/** Closest points on two segments. Returns the midpoint of the bridging gap. */
export function segmentProximity(
  a0: Vec3,
  a1: Vec3,
  b0: Vec3,
  b1: Vec3,
): { gap: number; point: Vec3; pointA: Vec3; pointB: Vec3; parallel: boolean } {
  const u = sub(a1, a0);
  const v = sub(b1, b0);
  const w = sub(a0, b0);
  const uu = dot(u, u);
  const vv = dot(v, v);
  const uv = dot(u, v);
  const uw = dot(u, w);
  const vw = dot(v, w);
  const denom = uu * vv - uv * uv;
  let s: number;
  let t: number;
  const parallel = denom < 1e-8 * uu * vv;
  if (parallel) {
    s = 0;
    t = vv > 1e-12 ? vw / vv : 0;
  } else {
    s = (uv * vw - vv * uw) / denom;
    t = (uu * vw - uv * uw) / denom;
  }
  s = Math.min(1, Math.max(0, s));
  t = Math.min(1, Math.max(0, t));
  // Re-clamp the partner after clamping, so endpoints stay honest.
  if (!parallel) {
    t = vv > 1e-12 ? (uv * s + vw) / vv : 0;
    t = Math.min(1, Math.max(0, t));
    s = uu > 1e-12 ? (uv * t - uw) / uu : 0;
    s = Math.min(1, Math.max(0, s));
  } else {
    t = Math.min(1, Math.max(0, t));
  }
  const pointA = lerp(a0, a1, s);
  const pointB = lerp(b0, b1, t);
  const gap = dist(pointA, pointB);
  return { gap, point: lerp(pointA, pointB, 0.5), pointA, pointB, parallel };
}

export function polylineLength(points: Vec3[]): number {
  let n = 0;
  for (let i = 1; i < points.length; i++) n += dist(points[i - 1], points[i]);
  return n;
}

export function roundIn(n: number, step = 1 / 16): number {
  return Math.round(n / step) * step;
}

/** Slope as inches per foot and as percent. 1/4 in/ft is 2.08%, 1/8 in/ft is 1.04%. */
export function formatSlope(inPerFt: number): string {
  const percent = (inPerFt / 12) * 100;
  const named =
    Math.abs(inPerFt - 0.25) < 1e-6 ? "1/4 in/ft" : Math.abs(inPerFt - 0.125) < 1e-6 ? "1/8 in/ft" : `${inPerFt.toFixed(3)} in/ft`;
  return `${named} (${percent.toFixed(2)}%)`;
}

export function formatIn(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  const whole = Math.floor(a + 1e-9);
  let sixteenths = Math.round((a - whole) * 16);
  let w = whole;
  if (sixteenths === 16) {
    w += 1;
    sixteenths = 0;
  }
  if (sixteenths === 0) return `${sign}${w}"`;
  const g = gcd(sixteenths, 16);
  return `${sign}${w > 0 ? `${w} ` : ""}${sixteenths / g}/${16 / g}"`;
}

export function formatFtIn(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  const ft = Math.floor(a / 12);
  const inch = a - ft * 12;
  if (ft === 0) return `${sign}${formatIn(inch)}`;
  return `${sign}${ft}' ${formatIn(inch)}`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function sizeLabel(size: Nominal, branch?: Nominal): string {
  if (branch && branch !== size) return `${size}×${size}×${branch}`;
  return `${size}"`;
}

export const NOMINALS: Nominal[] = [1.25, 1.5, 2, 3, 4];
