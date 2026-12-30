import { Vector3 as V } from "three";
import { separateNonNeighbors, type Solid } from "./interference";
import type { DataSet } from "./headroom";

export type StreetInput = {
  depth: number;
  source: DataSet;
  side: 1 | -1;
  short: number;
};
export type Assembly = { rolls: number[]; cuts: (number | null)[] };
const angle = Math.PI / 8,
  pitch = Math.atan(1 / 48),
  c = Math.cos(pitch),
  s = Math.sin(pitch);
const heading = (t: number, az: number) =>
  new V(Math.cos(t) * Math.sin(az), -Math.sin(t), Math.cos(t) * Math.cos(az));
// Inlet pipe starts at the lower tee stop. The last four spaces run at
// minimum fall. Allow two opposing transverse runs to cancel in X.
export function streetPlan(input: StreetInput, lastStreetRoll?: number) {
  const { source, depth, side, short } = input;
  if (
    !Number.isFinite(depth) ||
    depth < 4 ||
    depth > 9 ||
    !Number.isFinite(short) ||
    short < 3.125 ||
    short > 7 ||
    ![1, -1].includes(side) ||
    !["print", "table"].includes(source)
  )
    throw Error("Outside the street trial");
  const catalog = source === "print",
    large = catalog ? 1.25 : 1.31,
    street = catalog ? 11 / 16 : 0.69,
    small = catalog ? 0.5 : 0.69;
  const bearing = side * Math.acos((Math.cos(angle) - s * s) / (c * c));
  const t = Math.PI / 24; // 7½° below horizontal after the first two coplanar bends
  const start =
    bearing -
    side * Math.acos((Math.cos(angle) - s * Math.sin(t)) / (c * Math.cos(t)));
  const axes = [
    new V(0, -1, 0),
    heading(Math.PI / 6, start),
    heading(t, start),
    heading(pitch, bearing),
    heading(pitch, 0),
    heading(pitch, -bearing),
    heading(pitch, 0),
  ];
  const d1 = large + 1.5,
    d2 = street + 1.5;
  // The optional last spigot fixes the last transverse spacing. Roll
  // bend two first, then yaw the pair together to keep bend three exact.
  if (lastStreetRoll !== undefined) {
    if (
      side !== 1 ||
      !Number.isFinite(lastStreetRoll) ||
      Math.abs(lastStreetRoll) > 5
    )
      throw Error("Use the forward construction within five degrees");
    const u = heading(Math.PI / 6, 0);
    const v = heading(t, 0).applyAxisAngle(u, (lastStreetRoll * Math.PI) / 180);
    const yaw =
      bearing -
      Math.acos((Math.cos(angle) + s * v.y) / (c * Math.hypot(v.x, v.z))) -
      Math.atan2(v.x, v.z);
    const up = new V(0, 1, 0);
    axes[1] = u.applyAxisAngle(up, yaw);
    axes[2] = v.applyAxisAngle(up, yaw);
  }
  const delta = (0.375 - d1 * axes[1].x - d2 * axes[2].x) / axes[3].x;
  const distances = [
    0,
    d1,
    d2,
    short + Math.max(delta, 0),
    4,
    short + Math.max(-delta, 0),
  ];
  if (lastStreetRoll !== undefined) {
    distances[5] = small + 1.5;
    distances[3] = distances[5] + delta;
  }
  const sum = new V();
  for (let i = 1; i < 6; i++) sum.addScaledVector(axes[i], distances[i]);
  const final = (32 - sum.z) / c;
  const drop = 3.9375 + depth + sum.y - final * s;
  const cuts = [
    drop - large,
    null,
    null,
    distances[3] - street - small,
    4 - 2 * small,
    lastStreetRoll === undefined ? distances[5] - 2 * small : null,
    final - (lastStreetRoll === undefined ? small : street),
  ];
  return { cuts, rolls: relativeRolls(axes) };
}
export function relativeRolls(axes: V[]) {
  const normals = axes
    .slice(1)
    .map((a, i) => axes[i].clone().cross(a).normalize());
  const rolls = normals.map((n, i) => {
    const prev = i ? normals[i - 1] : new V(-1, 0, 0);
    return (
      (Math.atan2(axes[i].dot(prev.clone().cross(n)), prev.dot(n)) * 180) /
      Math.PI
    );
  });
  return rolls;
}

// Rebuild the mating faces from the five full cuts and six relative
// rolls. Null means direct spigot engagement, never a zero-length pipe.
export function streetReplay(
  input: StreetInput,
  plan: Assembly,
  lastStreet = false,
  frame = { left: 28.75, right: 43.25, bottom: -12, z: 32 },
) {
  const A =
    input.source === "print"
      ? [1.25, 0.6875, 0.6875, 0.5, 0.5, 0.5]
      : [1.31, 0.69, 0.69, 0.69, 0.69, 0.69];
  if (lastStreet) A[5] = A[1];
  const parts = A.map((outlet, i) => ({
    angle: i === 0 ? 60 : 22.5,
    outlet,
    tip: i === 1 || i === 2 || (lastStreet && i === 5) ? 1.5 : 0,
  }));
  return replayChain(input.depth, plan, parts, frame);
}

export function replayChain(
  depth: number,
  plan: Assembly,
  parts: { angle: number; outlet: number; tip: number }[],
  frame: {
    left: number;
    right: number;
    bottom: number;
    z: number;
    offsetX?: number;
    outletGrade?: number;
  },
) {
  const { cuts, rolls } = plan;
  const count = parts.length;
  if (
    cuts.length !== count + 1 ||
    rolls.length !== count ||
    !rolls.every(Number.isFinite) ||
    cuts.some((x, i) => (parts[i]?.tip ? x !== null : !Number.isFinite(x)))
  )
    throw Error("Check rolls, pipe lengths and direct insertions");
  const axes = [new V(0, -1, 0)],
    starts: V[] = [],
    ends: V[] = [],
    centers: V[] = [];
  const normal = new V(-1, 0, 0);
  let p = new V(36, 3.9375, 0);
  const shapes: Solid[][] = [],
    names: string[] = [];
  let bay = Infinity,
    cutMargin = Infinity;
  const deck = (vertex: V, u?: V, r = 1.5) => {
    const x = u ? r * Math.hypot(u.y, u.z) : r,
      y = u ? r * Math.hypot(u.x, u.z) : r;
    bay = Math.min(
      bay,
      vertex.x - x - frame.left,
      frame.right - vertex.x - x,
      vertex.y - y - frame.bottom,
      -0.75 - vertex.y - y,
    );
  };
  for (let i = 0; i <= count; i++) {
    const u = axes[i];
    starts.push(p);
    const length = cuts[i];
    if (length !== null) {
      cutMargin = Math.min(cutMargin, length - (i === count ? 0.75 : 1.5));
      const end = p.clone().addScaledVector(u, length);
      shapes.push([{ a: p, b: end, axis: u, r: 1.1875 }]);
      names.push("Pipe " + i);
      if (i > 0) {
        deck(p, u, 1.1875);
        deck(end, u, 1.1875);
      }
      p = end;
    }
    ends.push(p);
    if (i === count) break;
    const { tip: direct, angle, outlet } = parts[i];
    const o = p.clone().addScaledVector(u, direct || outlet);
    centers.push(o);
    normal.applyAxisAngle(u, (rolls[i] * Math.PI) / 180);
    const v = u.clone().applyAxisAngle(normal, (angle * Math.PI) / 180);
    axes.push(v);
    const left = p.clone().addScaledVector(u, direct ? 0 : -0.75);
    p = o.clone().addScaledVector(v, outlet);
    const right = p.clone().addScaledVector(v, 0.75);
    deck(o);
    deck(left, u);
    deck(right, v);
    shapes.push([
      { a: o, b: o, r: 1.5 },
      { a: o, b: left, axis: u, r: 1.5 },
      { a: o, b: right, axis: v, r: 1.5 },
    ]);
    names.push("Bend " + (i + 1));
  }
  const pairs = separateNonNeighbors(shapes, names, axes);
  const error = p.distanceTo(
    new V(36 + (frame.offsetX ?? 0.375), -depth, frame.z),
  );
  const direction = axes[count].distanceTo(new V(0, -(frame.outletGrade ?? .25), 12).normalize());
  const grade = axes.every((u) => -48 * u.y + 1e-10 >= Math.hypot(u.x, u.z));
  const deckGap = -0.75 - (ends[0].y + 0.75);
  const closes = error < 1e-8 && direction < 1e-9 && grade && cutMargin >= 0;
  const screened = closes && bay >= 0 && pairs.separate;
  return {
    axes,
    starts,
    ends,
    centers,
    deckGap,
    bay,
    cutMargin,
    pairs,
    error,
    direction,
    grade,
    closes,
    screened,
  };
}
export function street(input: StreetInput) {
  const plan = streetPlan(input),
    check = streetReplay(input, plan);
  return { input, plan, check };
}
export type Street = ReturnType<typeof street>;
