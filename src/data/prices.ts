import type { Material } from "../types";

/**
 * Retail figures that showed up in Home Depot search snippets on 2026-12-06.
 * The product pages themselves returned 403 from this environment, so every
 * number is unverified. They are PVC shelf prices. ABS is not priced here:
 * the two materials do not share a price, and no ABS listing was opened.
 * Pipe stick price was not found; it is left blank on purpose.
 */
export interface PriceRow {
  catalogId: string;
  /** "2" or "3x2" or "4x3". */
  sizeKey: string;
  material: Material;
  usd: number;
  sourceName: string;
  sourceUrl: string;
  asOf: string;
  status: "unverified";
  note: string;
}

const HD = "Home Depot search snippet";
const AS_OF = "2026-12-06";

function hd(
  catalogId: string,
  sizeKey: string,
  usd: number,
  url: string,
  note: string,
): PriceRow {
  return {
    catalogId,
    sizeKey,
    material: "PVC",
    usd,
    sourceName: HD,
    sourceUrl: url,
    asOf: AS_OF,
    status: "unverified",
    note,
  };
}

export const PRICES: PriceRow[] = [
  hd("quarter-bend", "2", 1.96, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/2/N-5yc1vZ1z18i3xZ1z0u2la", "Charlotte 2 in PVC DWV 90 hub×hub, snippet $1.96"),
  hd("long-sweep", "2", 3.29, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/2/N-5yc1vZ1z18i3xZ1z0u2la", "Charlotte 2 in PVC DWV long-sweep 90, snippet $3.29"),
  hd("eighth-bend", "2", 1.85, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/2/N-5yc1vZ1z18i3xZ1z0u2la", "Charlotte 2 in PVC DWV 45 hub×hub, snippet $1.85"),
  hd("san-tee", "2", 3.25, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/2/Tee/N-5yc1vZ1z18i3xZ1z0u2laZ1z1b36h", "Charlotte 2 in PVC DWV sanitary tee, snippet $3.25"),
  hd("san-tee", "3", 12.27, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/3/N-5yc1vZ1z18i3xZ1z0u2l0", "Charlotte 3 in PVC DWV sanitary tee, snippet $12.27"),
  hd("wye", "1.5", 6.96, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/Wye/N-5yc1vZ1z18i3xZ1z1b342", "Charlotte 1-1/2 in PVC DWV wye, snippet $6.96"),
  hd("wye", "2", 6.92, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/Wye/N-5yc1vZ1z18i3xZ1z1b342", "Charlotte 2 in PVC DWV wye, snippet $6.92"),
  hd("wye", "3", 16.91, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/Wye/N-5yc1vZ1z18i3xZ1z1b342", "Charlotte 3 in PVC DWV wye, snippet $16.91"),
  hd("wye-reducing", "3x2", 11.28, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/Wye/N-5yc1vZ1z18i3xZ1z1b342", "Charlotte 3×3×2 PVC DWV wye, snippet $11.28"),
  hd("combo", "3", 24.17, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/Wye/N-5yc1vZ1z18i3xZ1z1b342", "Charlotte 3 in PVC combo wye & 1/8 bend, snippet $24.17"),
  hd("combo", "3x2", 14.22, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/Wye/N-5yc1vZ1z18i3xZ1z1b342", "Charlotte 3×3×2 PVC combo, snippet $14.22. No separate catalog row is stored for that reducing combo; price kept for reference."),
  hd("p-trap", "1.5", 6.79, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/White/P-Trap/N-5yc1vZ1z18i3xZ1z0vm5fZ1z1zrx1", "Charlotte 1-1/2 in PVC DWV P-trap solvent weld, snippet $6.79"),
  hd("p-trap", "2", 5.74, "https://www.homedepot.com/b/Plumbing-Pipe-Fittings-Fittings-PVC-Fittings/2/N-5yc1vZ1z18i3xZ1z0u2la", "Charlotte 2 in PVC DWV P-trap solvent weld, snippet $5.74"),
  hd("closet-flange", "4x3", 5.93, "https://www.homedepot.com/p/Charlotte-Pipe-4-in-x-3-in-DWV-PVC-Closet-Flange-Hub-PVC008000600HD/203811504", "Charlotte 4×3 PVC closet flange, snippet $5.93"),
  hd("closet-flange", "4", 3.51, "https://www.homedepot.com/p/4-in-x-4-in-DWV-PVC-Closet-Flange-Hub-PVC008000800HD/203811508", "Charlotte 4×4 PVC closet flange, snippet $3.51. The modeled flange is 4×3."),
];

export function lookupPrice(catalogId: string, sizeKey: string): PriceRow | null {
  return PRICES.find((p) => p.catalogId === catalogId && p.sizeKey === sizeKey) ?? null;
}
