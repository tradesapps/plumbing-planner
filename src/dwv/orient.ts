import { sizeRow } from "../data/fittings";
import { len, mul, norm } from "../geom";
import type { BranchRoll, Material, Vec3 } from "../types";

/** Roll of a branch about the host, measured as how far the branch rises above horizontal. */
export const ROLL_STEPS = [0, 22.5, 45, 90] as const;

/** Nearest roll step. A fraction of a degree of drain slope stays at 0, not 22.5. */
export function snapRoll(riseDeg: number): number {
  const sign = riseDeg < -0.01 ? -1 : 1;
  const mag = Math.abs(riseDeg);
  let best: number = ROLL_STEPS[0];
  let gap = Infinity;
  for (const step of ROLL_STEPS) {
    const delta = Math.abs(mag - step);
    if (delta < gap) {
      gap = delta;
      best = step;
    }
  }
  return best === 0 ? 0 : sign * best;
}

export function orientBranch(
  hostAxis: Vec3,
  branchOut: Vec3,
  catalog: { branchDeg: number; branchIn: number; runUpIn: number; runDownIn: number },
  takeoff: BranchRoll["takeoff"],
): BranchRoll | undefined {
  if (len(hostAxis) < 0.2 || len(branchOut) < 0.2) return undefined;
  const host = norm(hostAxis);
  const branch = norm(branchOut);
  const riseDeg = (Math.asin(Math.max(-1, Math.min(1, branch.y))) * 180) / Math.PI;
  return {
    hostAxis: host,
    branchDir: branch,
    rollDeg: snapRoll(riseDeg),
    riseDeg,
    branchDeg: catalog.branchDeg,
    branchIn: catalog.branchIn,
    runUpIn: catalog.runUpIn,
    runDownIn: catalog.runDownIn,
    takeoff,
  };
}

/** Charlotte 600/601 (wye), 501 (combo), or 400/401 (sanitary tee) legs for this size label. */
export function catalogLegs(catalogId: string, sizeLabel: string, material: Material): {
  branchDeg: number;
  branchIn: number;
  runUpIn: number;
  runDownIn: number;
} {
  const branchDeg = catalogId.includes("wye") ? 45 : 90;
  const row = sizeRow(catalogId, sizeLabel, material);
  const branchIn = row?.branch ?? row?.centerToEnd ?? (branchDeg === 45 ? 4.625 : 3.5);
  const runUpIn = row?.runUp ?? row?.run ?? row?.centerToEnd ?? 4;
  const runDownIn = row?.runDown ?? row?.run ?? row?.centerToEnd ?? 1.5;
  return { branchDeg, branchIn, runUpIn, runDownIn };
}

/** Sentence for a fitting note and the on-screen callout. */
export function rollPhrase(roll: BranchRoll): string {
  const way = roll.rollDeg < 0 ? "down " : "";
  return `Rolled ${way}${Math.abs(roll.rollDeg)}° about the run. Charlotte branch ${roll.branchIn.toFixed(2)}", run ${roll.runUpIn.toFixed(2)}" / ${roll.runDownIn.toFixed(2)}".`;
}

/** Flow into the fitting along the branch, turned around so it points out along the branch. */
export function branchOutOf(approach: Vec3): Vec3 {
  return mul(norm(approach), -1);
}
