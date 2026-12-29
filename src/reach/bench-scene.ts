import { Vector3 } from "three";
import { build, initial, MAX_GAP, type Pose } from "./model";
import type { BenchResult } from "./bench";

// Render only exposed shell geometry. A lab Pose computes its own cut on
// the assumption of full insertion. It must never become a bench record.
export function benchScene(r: BenchResult) {
  const { record: t, faces } = r;
  if (!r.intervals.measuredGap || t.gap > t.cut)
    throw Error("Recheck cut, gap and any seat marks before previewing.");
  if (
    Math.max(t.gap, r.nominalGap) > MAX_GAP ||
    Math.hypot(t.offset, t.advance) > 36
  )
    throw Error(
      "This viewer supports gaps through 12″ and readings within 36″ of the inlet. The worksheet still compares longer pairs.",
    );
  const pose = (
    gap: number,
    point: readonly [number, number, number],
  ): Pose => {
    const p = { ...initial, angle: r.angle, gap, roll: 0, turn: 0 };
    const m = build(p);
    if (
      m.face.distanceTo(new Vector3(...point)) > 1e-9 ||
      m.axis.distanceTo(m.i) > 1e-9
    )
      throw Error("Could not reproduce this face in the lab frame.");
    return p;
  };
  return {
    gap: pose(t.gap, faces.usingGap),
    full: faces.full ? pose(r.nominalGap, faces.full) : null,
    reading: {
      point: new Vector3(...faces.measured),
      axis: new Vector3(0, 0, -1),
    },
  };
}
