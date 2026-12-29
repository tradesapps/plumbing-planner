import { Vector3 as V } from "three";

export const DEPTH = 0.75,
  MAX_GAP = 12,
  LINK = 1;
export const TRAP_FACE = 6 + 19 / 32 + DEPTH,
  RISE = 4.75 - 2.25 - DEPTH;
export const RAD = Math.PI / 180;
export const parts = ["trap", "lead", "first", "pipe", "last", "tail"] as const;
export type Part = (typeof parts)[number];
export type State = "free" | "pin" | "installed";
export type Locks = Record<Part, State>;
export type Pose = {
  angle: 45 | 22.5;
  roll: number;
  turn: number;
  gap: number;
  trap: number | null;
  lead: number | null;
  tail: number | null; // exposed length to a free cut end, null at the outlet face
};
export type Target = { point: V; axis: V };
export const initial: Pose = {
  angle: 45,
  roll: 15,
  turn: 0,
  gap: 3,
  trap: null,
  lead: null,
  tail: null,
};
export const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
export const leg = (angle: Pose["angle"]) => (angle === 45 ? 1.5 : 0.5) + DEPTH;
const down = () => new V(0, 0, -1);
const horizontal = (deg: number) =>
  new V(Math.cos(deg * RAD), Math.sin(deg * RAD), 0);
const move = (p: V, axis: V, length: number) =>
  p.clone().addScaledVector(axis, length);
export function frame(yaw: number | null, lead: number | null = null) {
  const i = yaw === null ? down() : horizontal(yaw);
  const start =
    yaw === null
      ? new V(0, 0, -(lead ?? 0))
      : new V(0, 0, RISE).addScaledVector(i, TRAP_FACE + (lead ?? LINK));
  const zero = yaw === null ? new V(1, 0, 0) : down();
  const side = yaw === null ? new V(0, 1, 0) : new V(-i.y, i.x, 0);
  return { i, start, zero, side };
}
export const inletExposure = (p: Pose) =>
  p.trap === null ? p.lead : (p.lead ?? LINK);
export function inletCut(p: Pose) {
  if (p.trap !== null) return (p.lead ?? LINK) + 2 * DEPTH;
  return p.lead === null ? undefined : p.lead + DEPTH;
}
export function build(p: Pose) {
  const { i, start, zero, side } = frame(p.trap, p.lead);
  const a = p.angle * RAD,
    b = p.roll * RAD,
    t = p.turn * RAD,
    f = leg(p.angle);
  const c = Math.cos(a),
    s = Math.sin(a);
  const r = zero
    .clone()
    .multiplyScalar(Math.cos(b))
    .addScaledVector(side, Math.sin(b));
  const h = side
    .clone()
    .multiplyScalar(Math.cos(b))
    .addScaledVector(zero, -Math.sin(b));
  const v = i.clone().multiplyScalar(c).addScaledVector(r, s);
  const reverse = i.clone().multiplyScalar(s).addScaledVector(r, -c);
  const axis = v
    .clone()
    .multiplyScalar(c)
    .addScaledVector(reverse, s * Math.cos(t))
    .addScaledVector(h, s * Math.sin(t));
  const first = move(start, i, f),
    face1 = move(first, v, f),
    face2 = move(face1, v, p.gap);
  const last = move(face2, v, f),
    face = move(last, axis, f),
    point = move(face, axis, p.tail ?? 0);
  return {
    start,
    i,
    first,
    face1,
    face2,
    v,
    last,
    face,
    point,
    tailCut: p.tail === null ? null : p.tail + DEPTH,
    axis,
    cut: p.gap + 2 * DEPTH,
  };
}
export function fixedBy(locks: Locks, part: Part) {
  // A downstream lock fixes the entire anchored prefix of this serial assembly.
  return parts.slice(parts.indexOf(part)).find((k) => locks[k] !== "free");
}
export function conflict(p: Pose, next: Pose, locks: Locks) {
  const changes: Part[] = [];
  if (p.trap !== next.trap) changes.push("trap");
  if (inletExposure(p) !== inletExposure(next)) changes.push("lead");
  if (p.angle !== next.angle || p.roll !== next.roll) changes.push("first");
  if (p.gap !== next.gap) changes.push("pipe");
  if (p.turn !== next.turn) changes.push("last");
  if (p.tail !== next.tail) changes.push("tail");
  return changes.map((k) => fixedBy(locks, k)).find(Boolean);
}
