import { Vector3 as V } from "three";
import { basis, floor, type Terminal } from "../landing/model";
import { point } from "../stack/section";
import { radius, shell } from "../stack/studs";
export type Bend = 22.5 | 45 | 60;
export type Set3 = [Bend, Bend, Bend];
export type Scheme = {
  x: number;
  startY: number;
  end: Terminal;
  turns: Set3;
  source: "print" | "revit324" | "family";
};
export const radians = Math.PI / 180;
export const stop = (a: Bend, source: Scheme["source"]) =>
  a === 45
    ? 1.5
    : a === 60
      ? source === "family"
        ? 1.31
        : 1.25
      : source === "print"
        ? 0.5
        : 0.69;
export const down = new V(0, -1, 0);
const cos = (a: number) => Math.cos(a * radians);
export type Branch = { u: V; v: V; roll: number; sign: number };
export function directions(s: Scheme, roll: number): Branch[] {
  const [a, b, c] = s.turns;
  const st = Math.sin(a * radians);
  const u = new V(st * Math.sin(roll * radians), -cos(a), st * cos(roll));
  const w = basis(s.end).axis;
  const k = w.dot(u),
    det = 1 - k * k;
  if (det < 1e-12) return [];
  const p = (cos(b) - cos(c) * k) / det,
    q = (cos(c) - cos(b) * k) / det;
  const base = u.clone().multiplyScalar(p).addScaledVector(w, q);
  const h2 = 1 - base.lengthSq();
  if (h2 < -1e-10) return [];
  const n = u
    .clone()
    .cross(w)
    .multiplyScalar(Math.sqrt(Math.max(0, h2) / det));
  return (h2 <= 0 ? [1] : [-1, 1]).map((sign) => ({
    roll,
    sign,
    u,
    v: point(base, n, sign),
  }));
}
export function picture(s: Scheme, b: Branch, d: number, e: number) {
  const { u, v } = b;
  const w = basis(s.end).axis;
  const [A, B, C] = s.turns.map((a) => stop(a, s.source));
  const f = (s.end.z - d * u.z - e * v.z) / w.z;
  const y = s.end.y - f * w.y - d * u.y - e * v.y;
  const first = new V(s.x, y, 0),
    second = point(first, u, d),
    last = point(second, v, e);
  const start = new V(s.x, s.startY, 0),
    target = new V(s.end.x, s.end.y, s.end.z);
  const centers = [first, second, last],
    axes = [down, u, v, w],
    seats = [A, B, C];
  const cuts = [s.startY - y - A, d - A - B, e - B - C, f - C];
  return { s, b, d, e, f, centers, axes, seats, cuts, start, target };
}
export type Path = ReturnType<typeof picture>;
// A profile trial only. Around each corner screen a sphere and a pair
// of right cylinders reaching the socket mouths. They enclose the two
// adjacent straight sleeves in the bay for the assumed sweep radius.
export function limits(p: Path) {
  const { centers, axes, seats, cuts, target } = p;
  const reserves = [
    cuts[0] - 1.5,
    cuts[1] - 1.5,
    cuts[2] - 1.5,
    cuts[3] - 0.75,
    target.y - floor.base - radius * axes[3].z,
    floor.deck - target.y - radius * axes[3].z,
    target.x - floor.left - radius,
    floor.right - target.x - radius,
  ];
  const screen = (q: V, x: number, y: number) =>
    reserves.push(
      q.x - floor.left - x,
      floor.right - q.x - x,
      q.y - floor.base - y,
      floor.deck - q.y - y,
    );
  for (let i = 0; i < 3; i++) {
    const o = centers[i];
    screen(o, shell, shell);
    for (const j of [i, i + 1]) {
      const dir = axes[j];
      const lip = point(o, dir, (j === i ? -1 : 1) * (seats[i] + 0.75));
      screen(
        lip,
        shell * Math.hypot(dir.y, dir.z),
        shell * Math.hypot(dir.x, dir.z),
      );
    }
  }
  return reserves;
}
function grade(u: V) {
  return -u.y * 48 >= Math.hypot(u.x, u.z) - 1e-10;
}
// Impose X exactly by eliminating one distance. All remaining gate,
// lip and profile conditions are affine in the other distance.
// Optimize a common extra margin over that interval by bisection.
export type Corridor = { left: number; right: number };
export function best(
  s: Scheme,
  b: Branch,
  corridor?: Corridor,
  body = false,
  exposed = 0,
) {
  const { u, v } = b;
  if (!grade(u) || !grade(v)) return null;
  const solveD = Math.abs(u.x) > Math.abs(v.x);
  if (Math.max(Math.abs(u.x), Math.abs(v.x)) < 1e-9) return null;
  const delta = s.end.x - s.x;
  const get = (r: number) =>
    solveD
      ? picture(s, b, (delta - r * v.x) / u.x, r)
      : picture(s, b, r, (delta - r * u.x) / v.x);
  const reserves = (p: Path) => {
    const r = limits(p);
    if (exposed > 0)
      r.push(p.cuts[1] - 1.5 - exposed, p.cuts[2] - 1.5 - exposed);
    if (body) {
      // Along a shared axis each fitting extends by at least the larger
      // of its simulated ball radius and its center-to-mouth distance.
      const span = p.seats.map((a) => Math.max(shell, a + 0.75));
      r.push(p.d - span[0] - span[1] - 1e-6, p.e - span[1] - span[2] - 1e-6);
    }
    if (corridor)
      r.push(
        p.centers[1].x - corridor.left,
        corridor.right - p.centers[1].x,
        p.d - 2 * shell - 1e-6,
        p.e - 2 * shell - 1e-6,
      );
    return r;
  };
  const init = reserves(get(0)),
    other = reserves(get(1));
  const slopes = other.map((value, i) => value - init[i]);
  const clip = (margin: number) => {
    let low = 0,
      high = 128; // bounded demonstration only
    for (let i = 0; i < init.length; i++) {
      const step = slopes[i],
        left = margin - init[i];
      if (Math.abs(step) < 1e-11) {
        if (left > 1e-9) return null;
        continue;
      }
      if (step > 0) low = Math.max(low, left / step);
      else high = Math.min(high, left / step);
      if (low > high + 1e-9) return null;
    }
    return { low, high };
  };
  const full = clip(0);
  if (!full) return null;
  let low = 0,
    high = 3;
  for (let i = 0; i < 28; i++) {
    const m = (low + high) / 2;
    if (clip(m)) low = m;
    else high = m;
  }
  const band = clip(low)!;
  const path = get((band.low + band.high) / 2);
  const margin = Math.min(...reserves(path));
  if (margin < -1e-8 || !Number.isFinite(margin)) return null;
  return { path, margin, full };
}
export function search(s: Scheme, step = 1, corridor?: Corridor) {
  if (!(step >= 0.01 && step <= 90)) throw Error("Unsupported roll step");
  const results = [];
  for (let r = -180; r < 180; r += step) {
    for (const b of directions(s, r)) {
      const t = best(s, b, corridor);
      if (t) results.push(t);
    }
  }
  return results.sort((a, b) => b.margin - a.margin);
}
