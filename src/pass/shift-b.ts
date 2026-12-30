import { Vector3 as V } from "three";
import { relativeRolls, replayChain } from "../triple/street";

const grade = Math.atan(1 / 48),
  c = Math.cos(grade),
  s = Math.sin(grade);
const d1 = 3.375,
  d2 = 2.96875;
const part = [
  { angle: 60, outlet: 1.25, tip: 0 },
  { angle: 45, outlet: 1.46875, tip: 2.125 },
  { angle: 22.5, outlet: 0.6875, tip: 1.5 },
];
// Only the second spacing can change its pitch here. Both street tips
// engage directly, so the two center distances are fixed.
function legs(y: number) {
  const z = (Math.cos(Math.PI / 8) - y * s) / c;
  const x = Math.sqrt(1 - y * y - z * z);
  const v = new V(x, -y, z);
  const dot = Math.SQRT1_2 - 0.5 * y;
  const rr = 1 - y * y,
    cross = Math.sqrt(0.75 * rr - dot * dot);
  const u = new V((dot * x - cross * z) / rr, -0.5, (dot * z + cross * x) / rr);
  return { u, v, delta: u.clone().multiplyScalar(d1).addScaledVector(v, d2) };
}
function firstTrue(low: number, high: number, test: (y: number) => boolean) {
  for (let i = 0; i < 54; i++) {
    const mid = (low + high) / 2;
    if (test(mid)) high = mid;
    else low = mid;
  }
  return high;
}
// At the B datum this branch crosses the deck within [s, .08].
// The range is for the centerline and first lip only. Replay the solids too.
export function shiftWindow(depth: number) {
  const gap = (y: number) => {
    const { delta } = legs(y);
    return depth - 2.75 + delta.y - (46.25 - delta.z) / 48;
  };
  if (gap(s) < 0 || gap(0.08) > 0 || !Number.isFinite(depth))
    throw Error("Outside B depth range");
  const end = firstTrue(s, 0.08, (y) => gap(y) <= 0);
  return { min: 0.375 - legs(s).delta.x, max: 0.375 - legs(end).delta.x };
}
export function shiftedThree(
  depth: number,
  frame: Parameters<typeof replayChain>[3],
) {
  const x = frame.offsetX ?? 0.375;
  if (x > legs(s).delta.x + 1e-12 || x < legs(0.08).delta.x)
    throw Error("Outside B pitch branch");
  const y = firstTrue(s, 0.08, (y) => legs(y).delta.x <= x);
  const { u, v, delta } = legs(y);
  const tail = (frame.z - delta.z) / c;
  const lead = 3.9375 + depth + delta.y - tail * s;
  const plan = {
    rolls: relativeRolls([new V(0, -1, 0), u, v, new V(0, -s, c)]),
    cuts: [lead - 1.25, null, null, tail - 0.6875],
  };
  return { plan, check: replayChain(depth, plan, part, frame) };
}
export type Travel =
  | { shift: number; bends: 3 }
  | { shift: number; bends: 5; forward?: number; roll?: number };
