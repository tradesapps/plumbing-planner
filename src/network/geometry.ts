import { add, angleDeg, dist, dot, len, mul, norm, sub, v } from "../geom";
import type { Vec3 } from "../types";
import type { Link, Port, Size } from "../forecast/junction-sizes";
import { hubDepth } from "../route-fit";
import { sizeRow } from "../data/fittings";
export type Angle = 22.5 | 45 | 60 | 90;
export type Path = { points: Vec3[]; angles: Angle[] };
export const angles: Angle[] = [22.5, 45, 60, 90];
export const rad = Math.PI / 180;
export const at = (a: Vec3, u: Vec3, t: number) => add(a, mul(u, t));
export const unit = (a: Vec3, b: Vec3) => norm(sub(b, a));
export const cross = (a: Vec3, b: Vec3) =>
  v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const along = (u: Vec3, w: Vec3) => dist(norm(u), norm(w)) < 1e-7;
export const vertical = (u: Vec3) => Math.hypot(u.x, u.z) < 1e-8;
export function bendInfo(size: Size, angle: Angle, vent = false) {
  if (angle === 60) {
    const stop = { 1.5: 1, 2: 1.25, 3: 1 + 11 / 16, 4: 2 }[size];
    return { part: "319", stop, reach: stop + hubDepth[size] };
  }
  const key =
    angle === 22.5
      ? "sixteenth-bend"
      : angle === 45
        ? "eighth-bend"
        : vent
          ? "quarter-bend"
          : "long-sweep";
  const row = sizeRow(key, String(size), "ABS")!;
  return {
    part: row.note.part,
    stop: row.centerToEnd!,
    reach: row.centerToEnd! + hubDepth[size],
  };
}

// Axis b must make alpha with a and beta with c. Preserve both rolls.
export function intersect(
  a: Vec3,
  c: Vec3,
  alpha: number,
  beta: number,
  delta: Vec3,
) {
  const d = dot(a, c),
    den = 1 - d * d,
    x = Math.cos(alpha * rad),
    y = Math.cos(beta * rad);
  if (den < 1e-12) {
    if (Math.abs(x * d - y) > 1e-8) return [];
    const perp = at(delta, a, -dot(delta, a));
    return len(perp) < 1e-8
      ? []
      : [add(mul(a, x), mul(norm(perp), Math.sin(alpha * rad)))];
  }
  const b = add(mul(a, (x - d * y) / den), mul(c, (y - d * x) / den));
  const k = 1 - dot(b, b);
  if (k < -1e-10) return [];
  if (k <= 1e-12) return [norm(b)];
  const n = mul(cross(a, c), Math.sqrt(k / den));
  return [add(b, n), sub(b, n)];
}
function around(axis: Vec3, angle: number, step: number, ref: Vec3) {
  let e = at(ref, axis, -dot(ref, axis));
  if (len(e) < 1e-9)
    e = cross(axis, Math.abs(axis.x) < 0.9 ? v(1, 0, 0) : v(0, 0, 1));
  e = norm(e);
  const f = cross(axis, e),
    q = mul(axis, Math.cos(angle * rad)),
    sin = Math.sin(angle * rad);
  const dirs: Vec3[] = [];
  for (let i = 0; i < 360; i += step)
    dirs.push(
      at(at(q, e, sin * Math.cos(i * rad)), f, sin * Math.sin(i * rad)),
    );
  return dirs;
}

// Solve up to four axial lengths against the fixed 3D displacement.
// A single free length gives an interval. For larger null spaces we
// sample the additional coordinates, so an empty result remains open.
export function lengths(dirs: Vec3[], delta: Vec3, lo: number[], hi: number[]) {
  const n = dirs.length;
  const m = (["x", "y", "z"] as const).map((key) => [
    ...dirs.map((u) => u[key]),
    delta[key],
  ]);
  const piv: number[] = [],
    free: number[] = [];
  for (let j = 0; j < n; j++) {
    const r = piv.length;
    let i = r;
    for (let k = r + 1; k < 3; k++)
      if (Math.abs(m[k][j]) > Math.abs(m[i][j])) i = k;
    if (i === 3 || Math.abs(m[i][j]) < 1e-9) {
      free.push(j);
      continue;
    }
    [m[r], m[i]] = [m[i], m[r]];
    const a = m[r][j];
    for (let k = j; k <= n; k++) m[r][k] /= a;
    for (let k = 0; k < 3; k++)
      if (k !== r) {
        const b = m[k][j];
        for (let t = j; t <= n; t++) m[k][t] -= b * m[r][t];
      }
    piv.push(j);
  }
  if (
    m.slice(piv.length).some((r) => Math.abs(r[n]) > 1e-7) ||
    lo.some((a, i) => a > hi[i])
  )
    return [];
  // In a coplanar return two lengths may be free. Contract both
  // intervals against the seats of the pivot lengths before sampling.
  lo = lo.slice();
  hi = hi.slice();
  if (free.length > 1)
    for (let pass = 0; pass < 4; pass++)
      for (const [i, p] of piv.entries())
        for (const j of free) {
          const coeff = m[i][j];
          if (Math.abs(coeff) < 1e-10) continue;
          let low = m[i][n] - hi[p],
            high = m[i][n] - lo[p];
          for (const k of free)
            if (k !== j) {
              low -= Math.max(lo[k] * m[i][k], hi[k] * m[i][k]);
              high -= Math.min(lo[k] * m[i][k], hi[k] * m[i][k]);
            }
          lo[j] = Math.max(lo[j], Math.min(low / coeff, high / coeff));
          hi[j] = Math.min(hi[j], Math.max(low / coeff, high / coeff));
          if (lo[j] > hi[j] + 1e-8) return [];
        }
  const result: number[][] = [];
  const fixed = Array(n).fill(0) as number[];
  function visit(q: number) {
    if (q + 1 < free.length) {
      const j = free[q];
      for (const f of [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1]) {
        fixed[j] = lo[j] + f * (hi[j] - lo[j]);
        visit(q + 1);
      }
      return;
    }
    const j = free[q];
    let l = j == null ? 0 : lo[j],
      h = j == null ? 0 : hi[j];
    const a = fixed.slice(),
      b = Array(n).fill(0) as number[];
    if (j != null) b[j] = 1;
    for (const [row, p] of piv.entries()) {
      a[p] = m[row][n];
      for (let k = 0; k < q; k++) a[p] -= m[row][free[k]] * fixed[free[k]];
      b[p] = j == null ? 0 : -m[row][j];
      if (Math.abs(b[p]) < 1e-11) {
        if (a[p] < lo[p] - 1e-8 || a[p] > hi[p] + 1e-8) return;
      } else {
        const s = (lo[p] - a[p]) / b[p],
          t = (hi[p] - a[p]) / b[p];
        l = Math.max(l, Math.min(s, t));
        h = Math.min(h, Math.max(s, t));
      }
    }
    if (l > h + 1e-8) return;
    for (const f of h - l < 1e-7 ? [0] : [0.5, 0, 1, 0.2, 0.8]) {
      const values = a.map((v, i) => v + b[i] * (l + f * (h - l)));
      if (
        values.every(
          (v, i) =>
            Number.isFinite(v) && v >= lo[i] - 1e-8 && v <= hi[i] + 1e-8,
        )
      )
        result.push(values);
    }
  }
  visit(0);
  return result;
}

export type Travel = Port & { vent?: boolean };
export type Target = {
  end: Vec3;
  axis: Vec3;
  host?: Link;
  angle?: number;
  hostReach?: number;
};
export function* paths(
  p: Travel,
  t: Target,
  count: 0 | 1 | 2 | 3,
  step = 15,
  gap = 0,
  nominal = false,
): Generator<Path> {
  const u = p.axis && norm(p.axis),
    w = norm(t.axis),
    host = t.host;
  const delta = sub(t.end, p.point);
  const max = 2 * len(delta) + 100 + (host ? dist(host.a, host.b) : 0);
  const pitch = Math.atan(1 / 48) / rad;
  const join =
    t.angle === 90 && nominal && !p.vent ? 90 - pitch : (t.angle ?? 45);
  function* chain(axes: Vec3[], turns: Angle[]) {
    if (!p.vent && axes.some((q) => q.y > 1e-9)) return;
    const reach = turns.map((a) =>
      p.vent && a === 90 && p.size < 4
        ? sizeRow("vent-ell", String(p.size), "ABS")!.centerToEnd! +
          hubDepth[p.size]
        : bendInfo(p.size, a, a === 90 || p.vent).reach,
    );
    const lo = axes.map((_, j) => (reach[j - 1] ?? 0) + (reach[j] ?? 0));
    for (let j = 1; j < turns.length; j++) lo[j] += gap;
    const hi = lo.map(() => max);
    if (host) {
      lo[lo.length - 1] += t.hostReach ?? 0;
      axes = [...axes, mul(w, -1)];
      lo.push(0.01);
      hi.push(dist(host.a, host.b) - 0.01);
    }
    for (const x of lengths(axes, delta, lo, hi)) {
      const points = [p.point];
      for (let i = 0; i <= turns.length; i++)
        points.push(at(points[i], axes[i], x[i]));
      const goal = host ? at(host.a, w, x[x.length - 1]) : t.end;
      if (dist(points[points.length - 1], goal) > 1e-6) continue;
      points[points.length - 1] = goal;
      yield { points, angles: turns };
    }
  }
  if (!count) {
    if (host && !u) {
      const projection = -dot(delta, w);
      const offset = len(at(delta, w, projection));
      if (offset > 1e-7)
        yield* chain(
          [norm(at(delta, w, projection + offset / Math.tan(join * rad)))],
          [],
        );
    } else if (host) {
      if (Math.abs(angleDeg(u!, w) - join) < 1e-6) yield* chain([u!], []);
    } else if (!u || along(u, w)) yield* chain([w], []);
    return;
  }
  if (!u) {
    // No prescribed heading. At each trial station use the terminal
    // plane and the last direction to recover an exact first turn.
    if (count !== 1) return;
    for (const last of host
      ? around(w, join, Math.max(step, 30), delta)
      : [w]) {
      const stations = host ? [0.125, 0.25, 0.5, 0.75, 0.875] : [0];
      for (const f of stations) {
        const target = host ? at(delta, w, dist(host.a, host.b) * f) : delta;
        const transverse = at(target, last, -dot(target, last));
        if (len(transverse) < 1e-8) continue;
        for (const a of angles) {
          const first = add(
            mul(last, Math.cos(a * rad)),
            mul(norm(transverse), Math.sin(a * rad)),
          );
          yield* chain([first, last], [a]);
        }
      }
    }
    return;
  }
  if (count === 1) {
    if (host) {
      for (const a of angles)
        for (const b of intersect(
          u,
          w,
          nominal && vertical(u) && a === 90 && !p.vent ? a - pitch : a,
          join,
          delta,
        ))
          yield* chain([u, b], [a]);
    } else {
      const a = angles.find(
        (a) =>
          Math.abs(angleDeg(u, w) - a) < (nominal && a === 90 ? 1.194 : 1e-6),
      );
      if (a) yield* chain([u, w], [a]);
    }
  } else if (count === 2) {
    const ends = host ? around(w, join, step, delta) : [w];
    for (const z of ends) {
      if (!p.vent && z.y > 1e-9) continue;
      for (const a of angles)
        for (const b of angles)
          for (const m of intersect(u, z, a, b, delta))
            yield* chain([u, m, z], [a, b]);
    }
  } else if (!host) {
    for (const a of angles)
      for (const m of around(u, a, step, delta)) {
        if (!p.vent && m.y > 1e-9) continue;
        for (const b of angles)
          for (const c of angles)
            for (const k of intersect(m, w, b, c, delta))
              yield* chain([u, m, k, w], [a, b, c]);
      }
  }
}
