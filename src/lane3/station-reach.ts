import type { PortPoint } from "./port-network-checker";
import type { Interval } from "./ranges";
import { mainPoint } from "./main-stations";

export type StationExclusion = "framedFloor" | "branchGrade" | "dropClearance";
export interface StationReach {
  start: PortPoint;
  end: PortPoint;
  /** Omit for stages that can enclose or relocate an out-of-floor junction. */
  floor?: Interval & { worldRun: (p: PortPoint) => number };
  /** Rectangle enclosing every possible branch start in the local plan. */
  source?: { x: Interval; z: Interval; ceiling: number; clearanceLimited: boolean };
}

/** Necessary conditions only. Project both ends of the continuous cell,
 * allowing for station fitting and grid rounding before testing either bound.
 * The best elevation and shortest run may occur at different stations. Even
 * that optimistic combination must fail before we discard the whole cell. */
export function stationExclusion(reach: StationReach, cell: Interval): StationExclusion | undefined {
  const { start, end, floor, source } = reach;
  const slack = 1e-5;
  const a = mainPoint(start, end, cell.min - slack);
  const b = mainPoint(start, end, cell.max + slack);
  if (floor) {
    const lo = floor.worldRun(a), hi = floor.worldRun(b);
    if (Math.min(lo, hi) > floor.max + slack || Math.max(lo, hi) < floor.min - slack)
      return "framedFloor";
  }
  if (!source) return;
  const gap = (axis: "x" | "z") => Math.max(0, Math.min(a[axis], b[axis]) - source[axis].max,
    source[axis].min - Math.max(a[axis], b[axis]));
  const run = Math.hypot(gap("x"), gap("z"));
  if (source.ceiling - Math.min(a.y, b.y) + slack < run / 48)
    return source.clearanceLimited ? "dropClearance" : "branchGrade";
}
