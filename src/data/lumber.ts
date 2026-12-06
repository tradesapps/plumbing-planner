import type { JoistKind, StudKind } from "../types";

/**
 * Dressed dry sizes used across the US softwood trade.
 * These match the PS 20 dressed sizes (2x4 = 1.5 x 3.5, 2x6 = 1.5 x 5.5,
 * 2x8 = 1.5 x 7.25, 2x10 = 1.5 x 9.25, 2x12 = 1.5 x 11.25).
 * The PS 20 PDF was not re-opened for this prototype; the figures are the
 * standard mill sizes every framing schedule uses. Flagged in the README.
 */
export interface LumberSize {
  id: string;
  thicknessIn: number;
  depthIn: number;
  source: string;
}

export const STUDS: Record<StudKind, LumberSize> = {
  "2x4": { id: "2x4", thicknessIn: 1.5, depthIn: 3.5, source: "PS 20 dressed size" },
  "2x6": { id: "2x6", thicknessIn: 1.5, depthIn: 5.5, source: "PS 20 dressed size" },
};

export const JOISTS: Record<Exclude<JoistKind, "i-joist">, LumberSize> = {
  "2x8": { id: "2x8", thicknessIn: 1.5, depthIn: 7.25, source: "PS 20 dressed size" },
  "2x10": { id: "2x10", thicknessIn: 1.5, depthIn: 9.25, source: "PS 20 dressed size" },
  "2x12": { id: "2x12", thicknessIn: 1.5, depthIn: 11.25, source: "PS 20 dressed size" },
};

/** Generic I-joist placeholder. Hole charts are manufacturer-specific. */
export const I_JOIST_NOTE =
  "Web thickness and flange width here are placeholders (3/8 in web, flange as entered). They are not a Weyerhaeuser or Boise Cascade listing.";
