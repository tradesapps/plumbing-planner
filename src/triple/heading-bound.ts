import {
  add,
  sub,
  div,
  mul,
  sqrt,
  square,
  bound,
  real,
  unit,
  one,
  neg,
  type I,
} from "../bay/bounds";
import { heldDepth } from "./held-depth";
import { uncertainty } from "./height-range";
import type { Challenge } from "./return-batch";
const half = real(0.5),
  root = sqrt(real(0.75)),
  c45 = sqrt(half);
const c22 = sqrt(mul(half, add(one, c45))),
  s22 = sqrt(mul(half, sub(one, c45)));
type Ray = { x: I; z: I };
function rotate(a: Ray, b: Ray) {
  return {
    x: add(mul(a.x, b.z), mul(a.z, b.x)),
    z: sub(mul(a.z, b.z), mul(a.x, b.x)),
  };
}
function distance(a: Ray, b: Ray) {
  return sqrt(add(square(sub(a.x, b.x)), square(sub(a.z, b.z))));
}
const upper = (x: I) => Number(x.hi) / Number(unit);
const lower = (x: I) => Number(x.lo) / Number(unit);
const circle = (v: I) => sqrt(sub(one, square(v)));
// All allowed turns are multiples of 7.5 degrees in their own planes.
// Compare the first two turns' horizontal result to the circle of possible
// planar sums. Each subsequent turn contributes a bounded chord error.
export function headingBound(q: Challenge, drop: number) {
  const { s, gate } = q,
    t = s.end;
  if (!gate || t.grade !== 0.25 || (gate.left <= 36 && gate.right >= 36))
    return null;
  const initial = heldDepth(q, drop);
  if (!initial.excess || initial.excess.spare < 0) return null;
  const r = real(uncertainty),
    g = div(one, real(48));
  const available = sub(
    sub(sub(real(s.startY), real(drop)), real(1.31)),
    add(real(t.y), r),
  );
  const H = sub(available, mul(add(real(t.z), r), g));
  const d = real(4.37);
  const minX = real(
    Math.min(Math.abs(36 - gate.left), Math.abs(36 - gate.right)),
  );
  const maxX = real(
    Math.max(Math.abs(36 - gate.left), Math.abs(36 - gate.right)),
  );
  // If the first leg ran backward it alone would exhaust the budget.
  if (H.hi >= mul(half, d).lo) return null;
  let dMax = div(H, sub(half, mul(root, g)));
  if (dMax.lo <= 0n || dMax.hi < d.lo) return null;
  const side = div(minX, dMax);
  if (side.hi >= root.lo) return null;
  dMax = div(H, sub(half, mul(sqrt(sub(real(0.75), square(side))), g)));
  if (dMax.hi < d.lo) return null;
  const x = bound(div(minX, dMax).lo, div(maxX, d).hi);
  if (x.hi >= root.lo) return null;
  const ux = div(x, root);
  const u = { x: ux, z: circle(ux) };
  const span = sqrt(add(one, square(real(48))));
  const minSin = div(one, span);
  const shortest = real(3.13);
  const extra = div(real(initial.excess.spare), shortest);
  const incl = bound(minSin.lo, add(g, extra).hi);
  if (incl.hi >= unit) return null;
  // Every later leg except the terminal has length >=3.13. The terminal
  // has known grade and direction. Both satisfy the same bounds.
  const forward = div(sub(minSin, extra), g);
  const cap = Math.floor(
    upper(div(mul(sub(available, mul(d, half)), span), shortest)),
  );
  if (cap < 0 || cap > 100) return null;
  function projected(cos: I, p: I) {
    const z = div(sub(cos, mul(p, incl)), mul(circle(p), circle(incl)));
    if (z.lo <= 0n || z.hi >= unit) return null;
    return { z, x: circle(z) };
  }
  const turn = projected(half, half);
  if (!turn) return null;
  const rays = [
    rotate(u, turn),
    rotate(u, { z: turn.z, x: neg(turn.x) }),
  ].filter((v) => v.z.hi >= forward.lo);
  if (!rays.length) return null;
  let error = 0;
  for (const c of [half, c45, c22]) {
    const k = projected(c, incl);
    if (!k) return null;
    error = Math.max(error, upper(distance(k, { z: c, x: circle(c) })));
  }
  // 30 degrees minus 22.5 degrees.
  const step = rotate({ x: half, z: root }, { x: neg(s22), z: c22 });
  let grid = { x: real(0), z: one };
  let gap = Infinity;
  for (let i = 0; i < 48; i++) {
    for (const ray of rays) gap = Math.min(gap, lower(distance(ray, grid)));
    grid = rotate(grid, step);
  }
  const reach = cap * error;
  return {
    gap,
    cap,
    reach,
    error,
    branches: rays.length,
    excluded: gap > reach + 1e-8,
    down: upper(incl),
  };
}
