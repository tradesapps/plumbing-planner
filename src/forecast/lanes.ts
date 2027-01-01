import { elevationWindows } from "../grade";
import type { Vec3 } from "../types";

// All inputs are in inches. X crosses the joists. Z runs along them.
// These are clearance tests on projected envelopes, not a building code.
export type Lane = { name: string; x: number; radius: number };
export function reserve(lane: Lane, phase: number) {
  if (![lane.x, lane.radius, phase].every(Number.isFinite) || lane.radius < 0)
    throw Error("Invalid lane");
  const nearest = phase + 16 * Math.round((lane.x - phase) / 16);
  return { nearest, margin: Math.abs(lane.x - nearest) - 0.75 - lane.radius };
}

// Exact for an infinite grid of parallel 1.5-inch joists on 16-inch centers.
// Between a pair of edges each lane keeps its sign. Include isolated tangencies.
export function phases(lanes: Lane[]) {
  const bounds = new Set([0, 16]);
  for (const lane of lanes) {
    reserve(lane, 0);
    for (const side of [-1, 1]) {
      const edge = lane.x + side * (0.75 + lane.radius);
      bounds.add(((edge % 16) + 16) % 16);
    }
  }
  const ordered = [...bounds].sort((a, b) => a - b),
    out: number[][] = [];
  const fits = (x: number) =>
    lanes.every((l) => reserve(l, x).margin >= -1e-10);
  for (let i = 0; i < ordered.length; i++) {
    const x = ordered[i],
      y = ordered[i + 1] ?? x;
    if (!fits(x)) continue;
    const end = fits((x + y) / 2) ? y : x;
    const last = out[out.length - 1];
    if (last && last[1] === x) last[1] = end;
    else out.push([x, end]);
  }
  return out;
}

export type Mark = Vec3 & { part: string };
export function pinLine(name: string, points: Mark[]) {
  if (points.length < 2) throw Error("Two ends required");
  const check = elevationWindows(
    points,
    0.25,
    points.map((p) => ({ low: p.y, high: p.y })),
  );
  if (!check.ok) throw Error(name + " cannot reach section " + check.section);
  const legs = points.slice(1).map((b, i) => {
    const a = points[i],
      run = Math.hypot(a.x - b.x, a.z - b.z),
      fall = a.y - b.y;
    if (!run && fall <= 0) throw Error("Invalid vertical");
    return { a, b, run, fall, slope: run ? (fall * 12) / run : null };
  });
  return { name, points, legs };
}

// Count center planes strictly between two points. Endpoints in wood are
// handled by the separate opening check. Every continuous path between
// opposite sides must cross these planes, even if it doubles back.
export function separatingJoists(a: number, b: number, phase: number) {
  if (![a, b, phase].every(Number.isFinite))
    throw Error("Invalid joist coordinate");
  const first = Math.floor((Math.min(a, b) - phase) / 16) + 1;
  const last = Math.ceil((Math.max(a, b) - phase) / 16) - 1;
  return Math.max(0, last - first + 1);
}
