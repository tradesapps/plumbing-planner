import { ordersFor } from "./overshoot";
import { type Branch, type Scheme, directions, picture, stop } from "./mixed";
import { type Challenge } from "./return-batch";
import { corners, sources, outletBox } from "./outlet-box";
import { instructions } from "./check";
import { dropChoice } from "./drop-choice";

// First screen only. Eliminate the final run with the receiver grade.
// The two center spacings then vary affinely with the pinned drop length.
// A common length must pass the cut, deck and window limits at every corner.
function screen(q: Challenge, s: Scheme, b: Branch, held?: number) {
  const { u, v } = b,
    t = s.end,
    g = t.grade / 12;
  if (-48 * v.y < Math.hypot(v.x, v.z)) return null;
  const a = -u.y - g * u.z,
    c = -v.y - g * v.z,
    det = u.x * c - v.x * a;
  if (Math.abs(det) < 1e-8) return null;
  const dd = v.x / det,
    de = -u.x / det;
  let lo = 1.5,
    hi = 16;
  const clip = (base: number, rate: number) => {
    if (Math.abs(rate) < 1e-12) return base >= 0;
    if (rate > 0) lo = Math.max(lo, -base / rate);
    else hi = Math.min(hi, -base / rate);
    return lo <= hi && (held === undefined || (lo <= held && held <= hi));
  };
  const budget = s.startY - t.y - g * t.z,
    delta = t.x - s.x;
  for (const src of sources) {
    const [A, B, C] = s.turns.map((angle) => stop(angle, src));
    lo = Math.max(lo, s.startY + 1.5, s.startY + 2.25 - A);
    if (held !== undefined && held < lo) return null;
    for (const [x, y, z] of corners) {
      const depth = budget - A - y - g * z;
      const d = ((delta + x) * c - v.x * depth) / det,
        e = (u.x * depth - a * (delta + x)) / det;
      if (
        !clip(d - A - B - 1.75, dd) ||
        !clip(e - B - C - 1.75, de) ||
        !clip(
          t.z + z - d * u.z - e * v.z - (C + 0.75) / Math.hypot(1, g),
          -dd * u.z - de * v.z,
        )
      )
        return null;
      const mid = s.x + d * u.x;
      if (
        !clip(mid - Math.max(30.25, q.gate?.left ?? -Infinity), dd * u.x) ||
        !clip(Math.min(41.75, q.gate?.right ?? Infinity) - mid, -dd * u.x)
      )
        return null;
    }
  }
  const length = held ?? (lo + hi) / 2;
  const r = budget - stop(s.turns[0], "family") - length;
  const d = (delta * c - v.x * r) / det,
    e = (u.x * r - a * delta) / det;
  return { s, b, d, e, score: Math.min(length - lo, hi - length) };
}
export function reorient(q: Challenge, held?: number, step: 1 | 0.25 = 0.25) {
  if (held !== undefined && (!Number.isFinite(held) || held < 1.5))
    throw Error("Check installed length");
  if (step !== 1 && step !== 0.25) throw Error("Invalid step");
  const seeds = [];
  let branches = 0;
  for (const turns of ordersFor("all")) {
    const s = { ...q.s, turns, source: "family" as const };
    for (let r = -180; r < 180; r += step) {
      for (const b of directions(s, r)) {
        branches++;
        const seed = screen(q, s, b, held);
        if (seed) seeds.push(seed);
      }
    }
  }
  seeds.sort((a, b) => b.score - a.score);
  let checked = 0;
  for (const { s, b, d, e } of seeds.slice(0, 32)) {
    checked++;
    const p = { s, build: instructions(picture(s, b, d, e)) };
    const box =
      held === undefined
        ? dropChoice(q, p).choice?.box
        : outletBox(q, p, true, held);
    if (box?.status === "pinned")
      return { p, box, checked, branches, screened: seeds.length };
  }
  return { p: null, box: null, checked, branches, screened: seeds.length };
}
