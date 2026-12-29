import { build, type Pose, type Target, RAD, wrap } from "./model";
import { residual } from "./aim";

// Yaw of the rigid trap rotates every downstream point and vector about
// world Z. For each residual the farthest projection in the horizontal
// plane is either at an arc end or exactly opposite the target.
export function driftExtremes(p: Pose, t: Target, error: number) {
  if (p.trap === null) throw Error("Add a trap to check its heading.");
  if (!Number.isFinite(error) || error < 0 || error > 180)
    throw Error("Use a trap allowance from 0° to 180°.");
  const m = build(p),
    deltas = new Set([-error, error]);
  for (const key of ["point", "axis"] as const) {
    const a = m[key],
      b = t[key];
    const opposite = wrap(
      (Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) / RAD + 180,
    );
    if (Math.abs(opposite) <= error) deltas.add(opposite);
  }
  const samples = [...deltas].map((d) => {
    const trap = wrap(p.trap! + d);
    const { distance, degrees } = residual({ ...p, trap }, t);
    return { trap, roll: p.roll, turn: p.turn, distance, degrees };
  });
  return {
    point: samples.reduce((a, b) => (a.distance >= b.distance ? a : b)),
    axis: samples.reduce((a, b) => (a.degrees >= b.degrees ? a : b)),
  };
}
