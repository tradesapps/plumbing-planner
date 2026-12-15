export interface DrainGradeInput {
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  nominalSizeIn: string | number;
}

export interface Grade708Context {
  /** Facts that UPC 708.1 requires before the 4-inch allowance may apply. */
  impracticalFourInchSlopeException?: boolean;
  approvedFourInchSlopeException?: boolean;
}

export interface Grade708Result {
  passes: boolean;
  horizontalRunIn: number;
  actualFallIn: number;
  requiredFallIn: number;
  minimumSlopeInPerFoot: number;
}

/** Independent UPC 708.1 leaf check for one directed horizontal drain segment. */
export function checkUPC708Grade(input: DrainGradeInput, context: Grade708Context = {}): Grade708Result {
  const horizontalRunIn = Math.hypot(input.to.x - input.from.x, input.to.z - input.from.z);
  const actualFallIn = input.from.y - input.to.y;
  const nominalSize = Number(input.nominalSizeIn);
  const approvedLargePipeException = nominalSize >= 4 &&
    context.impracticalFourInchSlopeException === true &&
    context.approvedFourInchSlopeException === true;
  const minimumSlopeInPerFoot = approvedLargePipeException ? 0.125 : 0.25;
  const requiredFallIn = horizontalRunIn * minimumSlopeInPerFoot / 12;
  return {
    passes: horizontalRunIn <= 1e-8 || actualFallIn + 1e-8 >= requiredFallIn,
    horizontalRunIn,
    actualFallIn,
    requiredFallIn,
    minimumSlopeInPerFoot,
  };
}
