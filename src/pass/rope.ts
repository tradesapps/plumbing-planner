import {
  real,
  sub,
  mul,
  add,
  sqrt,
  square,
  one,
  zero,
  bound,
  higher,
  unit,
  type I,
} from "../bay/bounds";
export type Portal = { x: number; lo: number; hi: number };
type Point = { i: number; z: number };

// A shortest broken line through vertical windows is straight between
// active constraints. This graph supplies a good candidate only. The
// independent support inequality below is what excludes a path.
function path(rows: Portal[]) {
  const start = rows[0],
    finish = rows.at(-1)!;
  if (
    rows.length < 2 ||
    start.lo !== start.hi ||
    finish.lo !== finish.hi ||
    rows.some(
      (h, i) =>
        !Number.isFinite(h.x) || h.lo > h.hi || (i > 0 && h.x <= rows[i - 1].x),
    )
  )
    throw Error("Use fixed endpoints and strictly increasing stations");
  const nodes: Point[] = rows.flatMap((h, i) =>
    [...new Set([h.lo, h.hi])].filter(Number.isFinite).map((z) => ({ i, z })),
  );
  const cost = nodes.map(() => Infinity),
    prev = nodes.map(() => -1);
  cost[0] = 0;
  for (const [j, to] of nodes.entries()) {
    for (let i = 0; i < j; i++) {
      const a = nodes[i];
      if (!Number.isFinite(cost[i]) || a.i === to.i) continue;
      const dx = rows[to.i].x - rows[a.i].x,
        dz = to.z - a.z;
      const length = cost[i] + Math.hypot(dx, dz);
      if (length >= cost[j]) continue;
      let clear = true;
      for (let k = a.i + 1; k < to.i; k++) {
        const h = rows[k],
          z = a.z + ((h.x - rows[a.i].x) * dz) / dx;
        if (z < h.lo - 1e-10 || z > h.hi + 1e-10) {
          clear = false;
          break;
        }
      }
      if (clear) {
        cost[j] = length;
        prev[j] = i;
      }
    }
  }
  const waypoints: Point[] = [];
  for (let j = nodes.length - 1; j >= 0; j = prev[j])
    waypoints.unshift(nodes[j]);
  if (!Number.isFinite(cost.at(-1)!)) throw Error("Invalid plan window");
  return { waypoints, length: cost.at(-1)! };
}

function projection(q: I, h: Portal) {
  if (
    (!Number.isFinite(h.lo) && q.hi > 0n) ||
    (!Number.isFinite(h.hi) && q.lo < 0n)
  )
    return null;
  if (q.lo === 0n && q.hi === 0n) return zero;
  if (!Number.isFinite(h.lo)) return mul(q, real(h.hi));
  if (!Number.isFinite(h.hi)) return mul(q, real(h.lo));
  return mul(q, bound(real(h.lo).lo, real(h.hi).hi));
}
// For each leg, project (dx,dz) onto any unit vector
// (sqrt(1−q²),q). Summing leaves coefficient q_prev−q_next
// on an interior window. Minimize each coefficient independently.
// This is a lower bound even when the graph guessed the wrong bends.
export function support(rows: Portal[], slopes: number[]) {
  if (
    slopes.length + 1 !== rows.length ||
    slopes.some((q) => !(Math.abs(q) <= 1))
  )
    throw Error("Invalid unit projection");
  const base = sub(real(rows.at(-1)!.x), real(rows[0].x));
  let prev = zero,
    total = zero;
  for (const [i, h] of rows.entries()) {
    const q = real(Math.round((slopes[i] ?? 0) * Number(unit)) / Number(unit));
    const p = projection(sub(prev, q), h);
    if (!p) return base;
    total = add(total, p);
    if (i < slopes.length)
      total = add(
        total,
        mul(sub(real(rows[i + 1].x), real(h.x)), sqrt(sub(one, square(q)))),
      );
    prev = q;
  }
  return bound(higher(base.lo, total.lo), higher(base.hi, total.hi));
}
export function shortest(rows: Portal[]) {
  const { waypoints, length } = path(rows);
  const slopes: number[] = [];
  const lines = waypoints.map(({ i, z }) => ({ x: rows[i].x, z }));
  for (let j = 1; j < waypoints.length; j++) {
    const a = waypoints[j - 1],
      b = waypoints[j];
    const q = (b.z - a.z) / Math.hypot(b.z - a.z, rows[b.i].x - rows[a.i].x);
    for (let i = a.i; i < b.i; i++) slopes.push(q);
  }
  const cert = support(rows, slopes);
  return { lines, length, slopes, minimum: Number(cert.lo) / Number(unit) };
}
