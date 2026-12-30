import { Vector3 as V } from "three";
import { separateNonNeighbors, type Solid } from "./interference";
export const parts = [
  { n: 319, angle: 60, stop: 1.25, tip: 0 },
  { n: 320, angle: 60, stop: 1.3125, tip: 2.1875 },
  { n: 321, angle: 45, stop: 1.5, tip: 0 },
  { n: 323, angle: 45, stop: 1.46875, tip: 2.125 },
  { n: 324, angle: 22.5, stop: 0.5, tip: 0 },
  { n: 326, angle: 22.5, stop: 0.6875, tip: 1.5 },
] as const;
type Part = (typeof parts)[number];
export const rad = Math.PI / 180;
const g = 1 / 48,
  cos = 1 / Math.hypot(1, g),
  sin = g * cos;
const down = new V(0, -1, 0),
  up = new V(0, 1, 0),
  along = new V(0, 0, 1);
const X = 0.375,
  Z = 32;
function order(a: Part, b: Part) {
  const direct = !!(a.tip || b.tip),
    d0 = (a.tip || a.stop) + (b.tip || b.stop) + (direct ? 0 : 1.5);
  const drop = Math.cos(a.angle * rad);
  const z = (Math.cos(b.angle * rad) - sin * drop) / cos;
  const x2 = 1 - drop * drop - z * z;
  if (x2 < 0) return null;
  const x = Math.sqrt(x2);
  const needed = X / x;
  const side = d0 * x;
  const height = 1.5 + a.stop + g * Z + d0 * (drop - g * z);
  return {
    a,
    b,
    direct,
    d0,
    drop,
    x,
    z,
    needed,
    side,
    height,
    key: a.n + "/" + b.n,
  };
}
export const orders = parts
  .flatMap((a) =>
    parts.flatMap((b) => {
      if (a.tip && b.tip) return [];
      const row = order(a, b);
      return row ? [row] : [];
    }),
  )
  .sort((a, b) => a.side - b.side || a.height - b.height);
export type Pair = (typeof orders)[number];
export type Mode = "locked" | "swing" | "slide";
export type Move = {
  depth: number;
  side: 1 | -1;
  mode: Mode;
  exposure: number;
};
const turn = (u: V, ref: V, v: V) =>
  Math.atan2(u.dot(ref.clone().cross(v)), ref.dot(v)) / rad;
function startRay(axis: V, pole: V) {
  return pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
}
// From the two independent spins, reconstruct the middle axis twice,
// once looking out of each pipe. Its end faces must agree in 3D.
export function replayPair(
  r: Pair,
  end: V,
  exit: V,
  cuts: (number | null)[],
  spins: number[],
) {
  const first = new V(36, 3.9375, 0).addScaledVector(down, cuts[0]! + r.a.stop);
  const last = end.clone().addScaledVector(exit, -cuts[2]! - r.b.stop);
  const incoming = exit.clone().negate();
  const aim = (axis: V, pole: V, angle: number, roll: number) =>
    axis
      .clone()
      .multiplyScalar(Math.cos(angle * rad))
      .addScaledVector(
        startRay(axis, pole).applyAxisAngle(axis, roll * rad),
        Math.sin(angle * rad),
      );
  const u = aim(down, along, r.a.angle, spins[0]),
    back = aim(incoming, up, r.b.angle, spins[1]);
  const p = first
    .clone()
    .addScaledVector(u, (r.a.tip || r.a.stop) + (cuts[1] ?? 0));
  const q = last.clone().addScaledVector(back, r.b.tip || r.b.stop);
  return {
    gap: p.distanceTo(q),
    disagreement: back.add(u).length(),
    first,
    last,
  };
}
export function solveDuo(r: Pair, m: Move) {
  const { depth, mode, side, exposure } = m;
  if (!(
    depth >= 4 &&
    depth <= 9 &&
    exposure >= 0 &&
    exposure <= 3 &&
    [1, -1].includes(side)
  ))
    throw Error("Outside two-bend trial");
  const d = r.d0 + (r.direct ? 0 : exposure);
  const offset = d * side * r.x;
  const locked = mode === "locked";
  const shift = mode === "slide" ? offset - X : 0;
  const yaw =
    mode === "swing"
      ? Math.atan2(X, Z) - Math.asin(offset / Math.hypot(X, Z))
      : 0;
  const forward = new V(Math.sin(yaw), 0, Math.cos(yaw)),
    right = new V(forward.z, 0, -forward.x);
  const end = new V(36 + X + shift, -depth, Z);
  const w = forward.clone().multiplyScalar(cos).addScaledVector(down, sin);
  const u = forward
    .clone()
    .multiplyScalar(r.z)
    .addScaledVector(right, side * r.x)
    .addScaledVector(down, r.drop);
  const f = ((X + shift) * forward.x + Z * forward.z - d * r.z) / cos;
  const y = -depth + f * sin + d * r.drop;
  const first = new V(36, y, 0),
    last = first.clone().addScaledVector(u, d);
  const start = new V(36, 3.9375, 0);
  const axes = [down, u, w];
  const centers = [first, last];
  const starts = [
    start,
    first.clone().addScaledVector(u, r.a.tip || r.a.stop),
    last.clone().addScaledVector(w, r.b.stop),
  ];
  const ends = [
    first.clone().addScaledVector(down, -r.a.stop),
    last.clone().addScaledVector(u, -(r.b.tip || r.b.stop)),
    end,
  ];
  const cuts = [
    start.y - y - r.a.stop,
    r.direct ? null : d - r.a.stop - r.b.stop,
    f - r.b.stop,
  ];
  const spins = [
    turn(down, along, u),
    turn(w.clone().negate(), startRay(w, up), u.clone().negate()),
  ];
  const replay = replayPair(r, end, w, cuts, spins);
  const deckGap = -0.75 - y - r.a.stop - 0.75;
  const solids: Solid[][] = [],
    names: string[] = [];
  let bay = Infinity;
  const screen = (p: V, axis?: V, r = 1.5) => {
    const x = axis ? r * Math.hypot(axis.y, axis.z) : r,
      h = axis ? r * Math.hypot(axis.x, axis.z) : r;
    bay = Math.min(
      bay,
      p.x - 28.75 - x,
      43.25 - p.x - x,
      -0.75 - p.y - h,
      p.y + 12 - h,
    );
  };
  for (let i = 0; i < 3; i++) {
    const axis = axes[i];
    if (cuts[i] !== null) {
      solids.push([{ a: starts[i], b: ends[i], r: 1.1875, axis }]);
      names.push("Pipe " + i);
      if (i > 0) {
        screen(starts[i], axis, 1.1875);
        screen(ends[i], axis, 1.1875);
      }
    }
    if (i === 2) break;
    const o = centers[i],
      v = axes[i + 1];
    const left = ends[i]
      .clone()
      .addScaledVector(axis, i === 1 && r.b.tip ? 0 : -0.75);
    const right = starts[i + 1]
      .clone()
      .addScaledVector(v, i === 0 && r.a.tip ? 0 : 0.75);
    solids.push([
      { a: o, b: o, r: 1.5 },
      { a: o, b: left, r: 1.5, axis },
      { a: o, b: right, r: 1.5, axis: v },
    ]);
    names.push("Bend " + i);
    screen(o);
    screen(left, axis);
    screen(right, v);
  }
  const clearance = separateNonNeighbors(solids, names, axes);
  const closes =
    replay.gap < 1e-8 &&
    replay.disagreement < 1e-9 &&
    cuts[0]! >= 1.5 &&
    cuts[2]! >= 0.75 &&
    u.y * 48 <= -Math.hypot(u.x, u.z);
  const screened = closes && bay >= -1e-10 && clearance.separate;
  return {
    r,
    m,
    d,
    offset,
    shift,
    yaw: yaw / rad,
    end,
    axes,
    centers,
    starts,
    ends,
    cuts,
    spins,
    replay,
    deckGap,
    bay,
    clearance,
    closes,
    screened,
    locked,
  };
}
export type Duo = ReturnType<typeof solveDuo>;
