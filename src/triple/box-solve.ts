import { Vector3 as V } from "three";
import { inner, type Limit } from "./box-planes";

// A triple of independent axes closes the translation. Leave at most
// two cut lengths free. A pin removes the first cut from that choice.
export function parameterize(axes: V[], offset: V, pin: number | null) {
  const ids = axes.map((_, i) => i).filter((i) => pin === null || i > 0);
  let volume = 0,
    chosen: number[] = [];
  for (const i of ids)
    for (const j of ids)
      for (const k of ids) {
        if (!(i < j && j < k)) continue;
        const det = axes[i].dot(axes[j].clone().cross(axes[k]));
        if (Math.abs(det) > Math.abs(volume)) {
          volume = det;
          chosen = [i, j, k];
        }
      }
  if (Math.abs(volume) < 1e-8) return null;
  const free = ids.filter((i) => !chosen.includes(i));
  function complete(t: number[]) {
    const change = axes.map(() => 0);
    if (pin !== null) change[0] = pin;
    free.forEach((j, i) => (change[j] = t[i]));
    const d = offset.clone();
    axes.forEach((v, i) => d.addScaledVector(v, -change[i]));
    chosen.forEach((k, i) => {
      change[k] =
        d.dot(
          axes[chosen[(i + 1) % 3]].clone().cross(axes[chosen[(i + 2) % 3]]),
        ) / volume;
    });
    return change;
  }
  const origin = complete([0, 0]);
  const column = (i: number) =>
    complete([Number(i === 0), Number(i === 1)]).map((v, j) => v - origin[j]);
  return { origin, u: column(0), v: column(1), complete };
}

type Row = { a: number; b: number; c: number; name: string };
// Intersect half-planes incrementally. A violated new plane forces
// the next feasible point onto its boundary or the set is empty.
function clip(rows: Row[], margin: number) {
  let x = 0,
    y = 0;
  for (let i = 0; i < rows.length; i++) {
    const { a, b, c, name } = rows[i];
    if (a * x + b * y + c >= margin - 1e-10) continue;
    const norm = a * a + b * b;
    if (norm < 1e-22) return { failed: name };
    const scale = (margin - c) / norm;
    const px = a * scale,
      py = b * scale;
    let lo = -Infinity,
      hi = Infinity;
    for (let j = 0; j < i; j++) {
      const r = rows[j];
      const rate = r.b * a - r.a * b;
      const need = margin - r.c - r.a * px - r.b * py;
      if (rate > 1e-12) lo = Math.max(lo, need / rate);
      else if (rate < -1e-12) hi = Math.min(hi, need / rate);
      else if (need > 1e-9) return { failed: name + " + " + r.name };
    }
    if (lo > hi + 1e-10) return { failed: name };
    const t = Math.max(lo, Math.min(hi, 0));
    x = px - b * t;
    y = py + a * t;
  }
  return { point: [x, y] };
}
export function solveCorner(
  axes: V[],
  limits: Limit[],
  offset: V,
  pin: number | null,
) {
  const basis = parameterize(axes, offset, pin);
  if (!basis) return { failed: "dependent axes" };
  const rows = limits.map(({ slack, gradient: g, name }) => ({
    a: inner(g, basis.u),
    b: inner(g, basis.v),
    c: slack + inner(g, basis.origin),
    name,
  }));
  const first = clip(rows, 1e-7);
  if (!first.point) return { failed: first.failed };
  let result = first.point,
    low = 1e-7,
    high = 0.0625;
  for (let i = 0; i < 12; i++) {
    const m = (low + high) / 2;
    const v = clip(rows, m);
    if (v.point) {
      result = v.point;
      low = m;
    } else high = m;
  }
  return { change: basis.complete(result) };
}
