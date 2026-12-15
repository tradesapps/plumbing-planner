import { propagateLowerBound, type Interval } from "./ranges";

export interface MainSlopeConstraint {
  id: string;
  horizontalRunIn?: number;
  horizontalRunDimensionId?: string;
  downstreamElevationDimensionId: string;
  upstreamElevationIn: number;
  minimumSlopeInPerIn: number;
  reason?: string;
}

/** Prove a whole range box cannot meet the configured minimum drain grade. */
export function proveMainSlopeImpossible(
  box: Record<string, Interval>,
  constraints: MainSlopeConstraint[],
): string | undefined {
  for (const constraint of constraints) {
    const run = constraint.horizontalRunDimensionId
      ? box[constraint.horizontalRunDimensionId]
      : Number.isFinite(constraint.horizontalRunIn)
        ? { min: constraint.horizontalRunIn!, max: constraint.horizontalRunIn! }
        : undefined;
    const downstreamElevation = box[constraint.downstreamElevationDimensionId];
    if (!run || !downstreamElevation || !Number.isFinite(constraint.upstreamElevationIn) ||
        !Number.isFinite(constraint.minimumSlopeInPerIn) || constraint.minimumSlopeInPerIn <= 0) continue;

    const fall: Interval = {
      min: constraint.upstreamElevationIn - downstreamElevation.max,
      max: constraint.upstreamElevationIn - downstreamElevation.min,
    };
    const propagation = propagateLowerBound([run], [fall], constraint.minimumSlopeInPerIn);
    if (!propagation.feasible) {
      return constraint.reason ?? `UPC 708.1 minimum grade on ${constraint.id}`;
    }
  }
  return undefined;
}
