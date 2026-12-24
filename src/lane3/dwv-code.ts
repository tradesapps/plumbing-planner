import type { Nominal } from "../types";

/**
 * Private-occupancy DFU and trap/drain minima copied from `src/rules.ts`.
 * This leaf exists so the independent checker can enforce the same tables
 * without importing the rules engine.
 */
export interface DfuEntry {
  dfu: number;
  trap: Nominal;
  minDrain: Nominal;
}

export const LANE3_DFU: Record<"lavatory" | "water-closet" | "shower" | "clothes-washer" | "other", DfuEntry> = {
  lavatory: { dfu: 1, trap: 1.25, minDrain: 1.25 },
  "water-closet": { dfu: 3, trap: 3, minDrain: 3 },
  "clothes-washer": { dfu: 3, trap: 2, minDrain: 2 },
  shower: { dfu: 2, trap: 2, minDrain: 2 },
  other: { dfu: 1, trap: 1.25, minDrain: 1.25 },
};

/** UPC Table 703.2 rows used by `src/rules.ts`. */
export const UPC_703_2 = {
  horizontalDfu: { 1.25: 1, 1.5: 1, 2: 8, 3: 35, 4: 216 } as Record<Nominal, number>,
  verticalDfu: { 1.25: 1, 1.5: 2, 2: 16, 3: 48, 4: 256 } as Record<Nominal, number>,
  maxWaterClosets: { 1.25: 0, 1.5: 0, 2: 0, 3: 5, 4: 5 } as Record<Nominal, number>,
};

/** UPC Table 1002.2 trap-arm limits used by `src/rules.ts`. */
export const UPC_TRAP_ARM = {
  minIn: { 1.25: 2.5, 1.5: 3, 2: 4, 3: 6, 4: 8 } as Record<Nominal, number>,
  maxIn: { 1.25: 30, 1.5: 42, 2: 60, 3: 72, 4: 120 } as Record<Nominal, number>,
  waterClosetMaxIn: 72,
};

export const NOMINAL_SIZES: Nominal[] = [1.25, 1.5, 2, 3, 4];

export function asNominal(sizeIn: number): Nominal | undefined {
  return NOMINAL_SIZES.find((size) => Math.abs(size - sizeIn) <= 1e-9);
}

export function minimumDrainSizeForLoad(loadDfu: number, waterClosets: number, vertical: boolean): Nominal | undefined {
  const table = vertical ? UPC_703_2.verticalDfu : UPC_703_2.horizontalDfu;
  return NOMINAL_SIZES.find((size) => table[size] + 1e-9 >= loadDfu && UPC_703_2.maxWaterClosets[size] >= waterClosets);
}
