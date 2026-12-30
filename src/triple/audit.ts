import {
  bound,
  div,
  real,
  sub,
  add,
  mul,
  square,
  sqrt,
  ray,
  higher,
  one,
  two,
  zero,
  neg,
  type I,
} from "../bay/bounds";
import { type Terminal } from "../landing/model";

// Eliminate the second distance then the first, using exact integer
// arithmetic on the relaxed half-planes a*d + b*e <= c. Every distance
// is nonnegative so using lower coefficient bounds is optimistic.
export type Row = [bigint, bigint, bigint];
export function possible(rows: Row[]) {
  const head: [bigint, bigint][] = [];
  for (const [a, b, c] of rows) {
    if (b === 0n) head.push([a, c]);
    if (b > 0n)
      for (const [p, q, r] of rows)
        if (q < 0n) head.push([p * b - a * q, r * b - c * q]);
  }
  for (const [a, c] of head) {
    if (a === 0n && c < 0n) return false;
    if (a > 0n)
      for (const [p, r] of head) if (p < 0n && r * a < c * p) return false;
  }
  return true;
}
type Vector = { x: I; y: I; z: I };
const minusOne = neg(one);
const c = ray(2).x;
const face = real(2.25),
  deck = real(-0.75);
const minFall = div(one, sqrt(add(square(real(48)), one)));
export function audit45(
  end: Terminal,
  xlo: number,
  xhi = xlo,
  limit = 10000,
  maxDepth = 22,
) {
  if (
    ![end.x, end.y, end.z, end.grade, xlo, xhi].every(Number.isFinite) ||
    end.grade < 0.25 ||
    end.grade > 1 ||
    xlo > xhi
  )
    throw Error("Expected ordered positions and a graded terminal");
  const grade = div(real(end.grade), real(12));
  const wZ = div(one, sqrt(add(one, square(grade))));
  const wY = neg(mul(wZ, grade));
  const head = sub(sub(deck, face), add(real(end.y), mul(real(end.z), grade)));
  const forward = sub(real(end.z), mul(face, wZ));
  const delta = sub(real(end.x), bound(real(xlo).lo, real(xhi).hi));
  const length = neg(add(face, face));
  const passes = (u: Vector, v: Vector) => {
    if (v.y.lo > neg(minFall).hi) return false;
    const cost = (p: Vector) => sub(neg(p.y), mul(grade, p.z));
    return possible([
      [minusOne.lo, 0n, length.hi],
      [0n, minusOne.lo, length.hi],
      [cost(u).lo, cost(v).lo, head.hi],
      [u.z.lo, v.z.lo, forward.hi],
      [u.x.lo, v.x.lo, delta.hi],
      [-u.x.hi, -v.x.hi, -delta.lo],
    ]);
  };
  // For each half-circle, t = tan(theta/2) in [-1,1]. Reflect its
  // forward component to cover the reverse half with no angular gaps.
  const excludes = (t: I, sign: I) => {
    const t2 = square(t),
      denom = add(one, t2);
    const u = {
      x: mul(c, div(mul(two, t), denom)),
      y: neg(c),
      z: mul(mul(c, sign), div(sub(one, t2), denom)),
    };
    const k = add(mul(u.y, wY), mul(u.z, wZ));
    // v·u = v·w = c. Then v = c(u+w)/(1+k) ± n*((1-2c²/(1+k))/(1-k²))^½.
    const common = add(one, k),
      det = sub(one, square(k));
    if (common.lo <= 0n || det.lo <= 0n) return false;
    const rem = sub(one, div(mul(two, square(c)), common));
    if (rem.hi < 0n) return true;
    const factor = div(c, common);
    const amount = sqrt(div(bound(higher(0n, rem.lo), rem.hi), det));
    const normal = {
      x: sub(mul(u.y, wZ), mul(u.z, wY)),
      y: neg(mul(u.x, wZ)),
      z: mul(u.x, wY),
    };
    for (const s of [amount, neg(amount)]) {
      const component = (a: I, b: I, n: I) =>
        add(mul(factor, add(a, b)), mul(n, s));
      const v = {
        x: component(u.x, zero, normal.x),
        y: component(u.y, wY, normal.y),
        z: component(u.z, wZ, normal.z),
      };
      if (passes(u, v)) return false;
    }
    return true;
  };
  let boxes = 0,
    rejected = 0,
    depth = 0;
  const visit = (t: I, s: I, level: number): "excluded" | "budget" | "open" => {
    if (boxes >= limit) return "budget";
    boxes++;
    depth = Math.max(depth, level);
    if (excludes(t, s)) {
      rejected++;
      return "excluded";
    }
    const mid = (t.lo + t.hi) >> 1n;
    if (level >= maxDepth || mid <= t.lo || mid >= t.hi) return "open";
    const left = visit(bound(t.lo, mid), s, level + 1);
    return left === "excluded" ? visit(bound(mid, t.hi), s, level + 1) : left;
  };
  let status: "excluded" | "budget" | "open" = "excluded";
  for (const hemisphere of [one, minusOne]) {
    status = visit(bound(-one.hi, one.hi), hemisphere, 0);
    if (status !== "excluded") break;
  }
  return { status, boxes, rejected, depth };
}
