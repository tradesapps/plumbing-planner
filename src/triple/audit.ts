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
import type { Bend, Set3, Scheme } from "./mixed";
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
const deck = real(-0.75);
const cosine = (k: Bend) => (k === 60 ? real(0.5) : ray(k === 45 ? 2 : 1).x);
const sine = (k: Bend) =>
  k === 60 ? sqrt(real(0.75)) : ray(k === 45 ? 2 : 1).z;
const lip = (k: Bend, source: Scheme["source"]) =>
  k === 60
    ? source === "family"
      ? div(real(206), real(100))
      : real(2)
    : k === 45
      ? real(2.25)
      : source === "print"
        ? real(1.25)
        : div(real(144), real(100));
export type Family = [Bend, Bend] | Set3;
const minFall = div(one, sqrt(add(square(real(48)), one)));
export function audit45(
  end: Terminal,
  xlo: number,
  xhi = xlo,
  limit = 10000,
  maxDepth = 22,
) {
  return checkFamily([45, 45, 45], "print", end, xlo, xhi, limit, maxDepth);
}
export function checkFamily(
  seq: Family,
  source: Scheme["source"],
  end: Terminal,
  xlo: number,
  xhi = xlo,
  limit = 10000,
  maxDepth = 22,
  corridor?: {
    left: number;
    right: number;
    shell?: boolean;
    shoulder?: number;
    exposed?: number;
    backtrack?: number;
  },
  probe?: (degrees: number) => boolean,
) {
  if (corridor && !(corridor.left <= corridor.right))
    throw Error("Expected ordered limits");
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
  const A = cosine(seq[0]),
    S = sine(seq[0]),
    B = cosine(seq[1]),
    C = cosine(seq.at(-1)!);
  const first = lip(seq[0], source),
    second = lip(seq[1], source),
    last = lip(seq.at(-1)!, source);
  const head = sub(sub(deck, first), add(real(end.y), mul(real(end.z), grade)));
  const forward = sub(real(end.z), mul(last, wZ));
  const delta = sub(real(end.x), bound(real(xlo).lo, real(xhi).hi));
  // An optional screen treats neighboring corner spheres as solid.
  // It must never be used to exclude the parts from the catalog alone.
  if (
    corridor?.shoulder !== undefined &&
    !(corridor.shoulder >= 0 && corridor.shoulder <= 1.5)
  )
    throw Error("Check assumed inner radius");
  const spacing = (a: I, b: I) => {
    // Two full seated mouths cannot pass each other. A ball at the
    // opposite corner also cannot enter a mouth at this spacing.
    if (corridor?.shoulder === undefined)
      return corridor?.shell && add(a, b).hi < real(3).lo
        ? real(-3)
        : neg(add(a, b));
    const radius = real(corridor.shoulder);
    const low = (lip: I) => bound(higher(lip.lo, radius.lo));
    const sum = add(low(a), low(b));
    return neg(corridor?.shell && sum.lo < real(3).lo ? real(3) : sum);
  };
  const exposed = corridor?.exposed ?? 0;
  if (!(exposed >= 0 && exposed <= 2)) throw Error("Check exposed pipe length");
  // The exposed pipe is measured from mouth to mouth. A trial sphere
  // may already impose a greater spacing, so take the tighter bound.
  const separation = (a: I, b: I) => {
    const seat = spacing(a, b);
    const face = add(add(a, b), real(exposed));
    return exposed === 0 ? seat : neg(bound(higher(-seat.hi, face.lo)));
  };
  const len1 = separation(first, second),
    len2 = separation(second, last);
  if (seq.length === 2) {
    // d is the only inner length. Resolve the exact two possible
    // lateral components, relaxing each necessary constraint outwards.
    const z = div(add(C, mul(A, wY)), wZ);
    const x2 = sub(sub(one, square(A)), square(z));
    const excluded = {
      status: "excluded" as const,
      boxes: 1,
      rejected: 1,
      depth: 0,
    };
    if (limit < 1)
      return { status: "budget" as const, boxes: 0, rejected: 0, depth: 0 };
    if (x2.hi < 0n) return excluded;
    const x = sqrt(bound(higher(0n, x2.lo), x2.hi));
    const cost = sub(A, mul(grade, z));
    for (const sx of [x, neg(x)]) {
      if (
        possible([
          [minusOne.lo, 0n, len1.hi],
          [cost.lo, 0n, head.hi],
          [z.lo, 0n, forward.hi],
          [sx.lo, 0n, delta.hi],
          [-sx.hi, 0n, -delta.lo],
        ])
      )
        return { status: "open" as const, boxes: 1, rejected: 0, depth: 0 };
    }
    return excluded;
  }
  const passes = (u: Vector, v: Vector) => {
    if (v.y.lo > neg(minFall).hi) return false;
    const cost = (p: Vector) => sub(neg(p.y), mul(grade, p.z));
    return possible([
      [minusOne.lo, 0n, len1.hi],
      [0n, minusOne.lo, len2.hi],
      [cost(u).lo, cost(v).lo, head.hi],
      [u.z.lo, v.z.lo, forward.hi],
      [u.x.lo, v.x.lo, delta.hi],
      [-u.x.hi, -v.x.hi, -delta.lo],
      ...(corridor?.backtrack !== undefined
        ? ([
            [-u.x.hi, 0n, real(corridor.backtrack).hi],
            [-v.x.hi, 0n, real(corridor.backtrack).hi],
          ] as Row[])
        : []),
      ...(corridor
        ? ([
            [u.x.lo, 0n, sub(real(corridor.right), real(xlo)).hi],
            [-u.x.hi, 0n, sub(real(xhi), real(corridor.left)).hi],
          ] as Row[])
        : []),
    ]);
  };
  // For each half-circle, t = tan(theta/2) in [-1,1]. Reflect its
  // forward component to cover the reverse half with no angular gaps.
  const excludes = (t: I, sign: I) => {
    const t2 = square(t),
      denom = add(one, t2);
    const u = {
      x: mul(S, div(mul(two, t), denom)),
      y: neg(A),
      z: mul(mul(S, sign), div(sub(one, t2), denom)),
    };
    const k = add(mul(u.y, wY), mul(u.z, wZ));
    // v=pu+qw±h(u×w) with v·u=B and v·w=C. In the symmetric
    // case retain the tighter expression p=q=B/(1+k).
    const common = add(one, k),
      det = sub(one, square(k));
    if (common.lo <= 0n || det.lo <= 0n) return false;
    const equal = seq[1] === seq[2];
    const p = equal ? div(B, common) : div(sub(B, mul(C, k)), det);
    const q = equal ? p : div(sub(C, mul(B, k)), det);
    const rem = equal
      ? sub(one, div(mul(two, square(B)), common))
      : sub(one, add(mul(p, B), mul(q, C)));
    if (rem.hi < 0n) return true;
    const amount = sqrt(div(bound(higher(0n, rem.lo), rem.hi), det));
    const normal = {
      x: sub(mul(u.y, wZ), mul(u.z, wY)),
      y: neg(mul(u.x, wZ)),
      z: mul(u.x, wY),
    };
    for (const s of [amount, neg(amount)]) {
      const component = (a: I, b: I, n: I) =>
        add(equal ? mul(p, add(a, b)) : add(mul(p, a), mul(q, b)), mul(n, s));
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
  // Optional breadth-first discovery. Reject only by the same interval
  // inequalities as the audit. A failed midpoint is never an exclusion.
  if (probe) {
    const todo = [one, minusOne].map((sign) => ({
      t: bound(-one.hi, one.hi),
      sign,
      level: 0,
    }));
    let open = false;
    for (let i = 0; i < todo.length; i++) {
      if (boxes >= limit)
        return { status: "budget" as const, boxes, rejected, depth };
      const { t, sign, level } = todo[i];
      boxes++;
      depth = Math.max(depth, level);
      if (excludes(t, sign)) {
        rejected++;
        continue;
      }
      const mid = (t.lo + t.hi) >> 1n;
      const r = (2 * Math.atan(Number(mid) / Number(one.hi)) * 180) / Math.PI;
      if (probe(sign.lo > 0n ? r : r >= 0 ? 180 - r : -180 - r))
        return { status: "open" as const, boxes, rejected, depth };
      if (level >= maxDepth || mid <= t.lo || mid >= t.hi) {
        open = true;
        continue;
      }
      todo.push(
        { t: bound(t.lo, mid), sign, level: level + 1 },
        { t: bound(mid, t.hi), sign, level: level + 1 },
      );
    }
    return {
      status: open ? ("open" as const) : ("excluded" as const),
      boxes,
      rejected,
      depth,
    };
  }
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
