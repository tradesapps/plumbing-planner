import type { Material, Nominal } from "../types";

/**
 * Dimensions are Charlotte Pipe ABS/PVC DWV catalog DC-DWV, updated April 7, 2026.
 * PDF: https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf
 *
 * Letter conventions, read off the catalog figures:
 * - Quarter bend / 1/8 / 1/16 (hub×hub): A is centerline intersection to the hub face.
 * - Street bends: A is center to the hub face, B is center to the spigot end.
 * - Sanitary tee (part 400): A is the branch, B is each run leg (one callout).
 * - Reducing sanitary tee (part 401): A is the upper run leg, B is the branch, C is the lower run leg.
 * - Wye (part 600) and combo (part 501): A is the long run leg, B the short run leg, C the branch.
 * - Coupling (part 100): A is the stop-to-stop gap, B is overall length.
 *   Socket depth used for cut lengths is (B − A) / 2.
 * - P-trap (part 706 X, page 57): A is the inlet centerline to the outlet hub face,
 *   B is the inlet centerline down to the outside bottom of the U, C is the outlet
 *   centerline down to that same outside bottom.
 * - Hub (page 10): A is the socket entrance diameter, B the diameter at the socket
 *   bottom, C the socket depth, D the minimum wall. That page does not list a hub
 *   outside diameter. The smallest outside the wall allows is B + 2D.
 *
 * NIBCO and Mueller/Streamline sheets were not retrieved for this prototype.
 * Where ABS is not given its own row, Charlotte says the PVC figure applies to both.
 */

export const CATALOG = {
  maker: "Charlotte Pipe",
  document: "ABS & PVC DWV Dimensional Catalog DC-DWV",
  updated: "2026-04-07",
  url: "https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf",
} as const;

export interface DimNote {
  part: string;
  page: number;
}

interface SizeRow {
  material: Material | "both";
  /** Center to hub face on a symmetric elbow, or branch center-to-end when that is the only hub number. */
  centerToEnd?: number;
  spigotToEnd?: number;
  run?: number;
  runUp?: number;
  runDown?: number;
  branch?: number;
  /** Coupling gap (A) and overall (B). */
  gap?: number;
  overall?: number;
  /** Extra catalog letters kept for traps and flanges. */
  letters?: Record<string, number>;
  note: DimNote;
}

export interface FittingFamily {
  id: string;
  name: string;
  ends: string;
  /** Turn the fitting makes, when it is a bend. */
  bendDeg: number | null;
  /** Branch takeoff measured from the upstream run, when it is a branch fitting. */
  branchDeg: number | null;
  pattern:
    | "quarter-bend"
    | "long-sweep"
    | "eighth-bend"
    | "sixteenth-bend"
    | "vent-ell"
    | "street-quarter"
    | "street-eighth"
    | "street-sixteenth"
    | "san-tee"
    | "san-tee-reducing"
    | "wye"
    | "wye-reducing"
    | "combo"
    | "closet-bend"
    | "closet-flange"
    | "coupling"
    | "p-trap"
    | "cleanout"
    | "bushing";
  /** Drainage direction changes this pattern is the usual choice for. */
  drainRoles: ("H-V" | "V-H" | "H-H" | "vent" | "trap" | "flange")[];
  rows: Partial<Record<string, SizeRow[]>>;
}

const both = "both" as const;

function row(
  material: Material | "both",
  part: string,
  page: number,
  dims: Omit<SizeRow, "material" | "note">,
): SizeRow {
  return { material, note: { part, page }, ...dims };
}

/** Key is the nominal, or "3x1.5" style for reducing fittings. */
export const FITTINGS: FittingFamily[] = [
  {
    id: "quarter-bend",
    name: "1/4 bend (sanitary 90°)",
    ends: "hub × hub",
    bendDeg: 90,
    branchDeg: null,
    pattern: "quarter-bend",
    drainRoles: ["H-V"],
    rows: {
      "1.5": [row(both, "300", 26, { centerToEnd: 1.75 })],
      "2": [
        row("PVC", "300", 26, { centerToEnd: 2 + 5 / 16 }),
        row("ABS", "300", 26, { centerToEnd: 2.25 }),
      ],
      "3": [row(both, "300", 26, { centerToEnd: 3 + 1 / 16 })],
      "4": [row(both, "300", 26, { centerToEnd: 3 + 7 / 8 })],
    },
  },
  {
    id: "long-sweep",
    name: "Long-sweep 1/4 bend",
    ends: "hub × hub",
    bendDeg: 90,
    branchDeg: null,
    pattern: "long-sweep",
    drainRoles: ["V-H", "H-V"],
    rows: {
      "1.5": [row(both, "304", 29, { centerToEnd: 2.75 })],
      "2": [row(both, "304", 29, { centerToEnd: 3.25 })],
      "3": [
        row("PVC", "304", 29, { centerToEnd: 4 + 1 / 16 }),
        row("ABS", "304", 29, { centerToEnd: 4 }),
      ],
      "4": [row(both, "304", 29, { centerToEnd: 4 + 15 / 16 })],
    },
  },
  {
    id: "eighth-bend",
    name: "1/8 bend (45°)",
    ends: "hub × hub",
    bendDeg: 45,
    branchDeg: null,
    pattern: "eighth-bend",
    drainRoles: ["H-V", "V-H", "H-H"],
    rows: {
      "1.5": [row(both, "321", 32, { centerToEnd: 1 + 1 / 8 })],
      "2": [row(both, "321", 32, { centerToEnd: 1.5 })],
      "3": [row(both, "321", 32, { centerToEnd: 1.75 })],
      "4": [row(both, "321", 32, { centerToEnd: 2 + 3 / 16 })],
    },
  },
  {
    id: "sixteenth-bend",
    name: "1/16 bend (22½°)",
    ends: "hub × hub",
    bendDeg: 22.5,
    branchDeg: null,
    pattern: "sixteenth-bend",
    drainRoles: ["H-V", "V-H", "H-H"],
    rows: {
      "1.5": [row(both, "324", 33, { centerToEnd: 0.5 })],
      "2": [
        row("PVC", "324", 33, { centerToEnd: 11 / 16 }),
        row("ABS", "324", 33, { centerToEnd: 0.5 }),
      ],
      "3": [row(both, "324", 33, { centerToEnd: 13 / 16 })],
      "4": [row(both, "324", 33, { centerToEnd: 1 })],
    },
  },
  {
    id: "vent-ell",
    name: "Vent ell (short-turn 90°)",
    ends: "hub × hub",
    bendDeg: 90,
    branchDeg: null,
    pattern: "vent-ell",
    drainRoles: ["vent"],
    rows: {
      "1.5": [row(both, "331", 35, { centerToEnd: 1 + 3 / 16 })],
      "2": [row(both, "331", 35, { centerToEnd: 1.5 })],
      "3": [row(both, "331", 35, { centerToEnd: 1 + 7 / 8 })],
    },
  },
  {
    id: "street-quarter",
    name: "Street 1/4 bend",
    ends: "spigot × hub",
    bendDeg: 90,
    branchDeg: null,
    pattern: "street-quarter",
    drainRoles: ["H-V"],
    rows: {
      "1.5": [row(both, "302", 28, { centerToEnd: 1.75, spigotToEnd: 2.5 })],
      "2": [row(both, "302", 28, { centerToEnd: 2 + 5 / 16, spigotToEnd: 3 + 3 / 16 })],
      "3": [row(both, "302", 28, { centerToEnd: 3 + 1 / 16, spigotToEnd: 4 + 9 / 16 })],
      "4": [row(both, "302", 28, { centerToEnd: 3 + 7 / 8, spigotToEnd: 5 + 5 / 8 })],
    },
  },
  {
    id: "street-eighth",
    name: "Street 1/8 bend (45°)",
    ends: "spigot × hub",
    bendDeg: 45,
    branchDeg: null,
    pattern: "street-eighth",
    drainRoles: ["H-V", "V-H", "H-H"],
    rows: {
      "1.5": [
        row("PVC", "323", 32, { centerToEnd: 1 + 1 / 8, spigotToEnd: 1 + 7 / 8 }),
        row("ABS", "323", 32, { centerToEnd: 1 + 1 / 16, spigotToEnd: 1 + 7 / 8 }),
      ],
      "2": [
        row("PVC", "323", 32, { centerToEnd: 1.5, spigotToEnd: 2 + 3 / 16 }),
        row("ABS", "323", 32, { centerToEnd: 1 + 15 / 32, spigotToEnd: 2 + 1 / 8 }),
      ],
      "3": [row(both, "323", 32, { centerToEnd: 1.75, spigotToEnd: 3.25 })],
      "4": [row(both, "323", 32, { centerToEnd: 2 + 3 / 16, spigotToEnd: 3 + 15 / 16 })],
    },
  },
  {
    id: "street-sixteenth",
    name: "Street 1/16 bend (22½°)",
    ends: "spigot × hub",
    bendDeg: 22.5,
    branchDeg: null,
    pattern: "street-sixteenth",
    drainRoles: ["H-H"],
    rows: {
      "1.5": [row(both, "326", 33, { centerToEnd: 0.5, spigotToEnd: 1.25 })],
      "2": [row(both, "326", 33, { centerToEnd: 11 / 16, spigotToEnd: 1.5 })],
      "3": [row(both, "326", 33, { centerToEnd: 13 / 16, spigotToEnd: 2 + 5 / 16 })],
      "4": [row(both, "326", 33, { centerToEnd: 1, spigotToEnd: 2.75 })],
    },
  },
  {
    id: "san-tee",
    name: "Sanitary tee",
    ends: "all hub",
    bendDeg: null,
    branchDeg: 90,
    pattern: "san-tee",
    drainRoles: ["H-V"],
    rows: {
      "1.5": [
        row("PVC", "400", 36, { branch: 1.75, run: 2.75 }),
        row("ABS", "400", 36, { branch: 1 + 23 / 32, run: 2 + 21 / 32 }),
      ],
      "2": [
        row("PVC", "400", 36, { branch: 2 + 5 / 16, run: 3 + 11 / 16 }),
        row("ABS", "400", 36, { branch: 2 + 5 / 16, run: 3 + 19 / 32 }),
      ],
      "3": [
        row("PVC", "400", 36, { branch: 3 + 1 / 16, run: 4 + 7 / 8 }),
        row("ABS", "400", 36, { branch: 3 + 1 / 32, run: 4 + 13 / 16 }),
      ],
      "4": [row(both, "400", 36, { branch: 3 + 7 / 8, run: 6 + 1 / 8 })],
    },
  },
  {
    id: "san-tee-reducing",
    name: "Sanitary tee, reducing",
    ends: "all hub",
    bendDeg: null,
    branchDeg: 90,
    pattern: "san-tee-reducing",
    drainRoles: ["H-V"],
    rows: {
      "3x1.5": [
        row("PVC", "401", 37, { runUp: 2 + 9 / 16, branch: 2 + 11 / 16, runDown: 1.75 }),
        row("ABS", "401", 37, { runUp: 2.5, branch: 2 + 5 / 8, runDown: 1 + 23 / 32 }),
      ],
      "3x2": [
        row("PVC", "401", 37, { runUp: 2 + 7 / 8, branch: 3 + 5 / 16, runDown: 2 + 1 / 8 }),
        row("ABS", "401", 37, { runUp: 2 + 7 / 8, branch: 3.25, runDown: 2 + 1 / 32 }),
      ],
      "2x1.5": [
        row("PVC", "401", 37, { runUp: 2 + 3 / 16, branch: 3 + 1 / 32, runDown: 1 + 15 / 16 }),
        row("ABS", "401", 37, { runUp: 2 + 3 / 16, branch: 3, runDown: 1 + 15 / 16 }),
      ],
      "4x3": [
        row("PVC", "401", 37, { runUp: 3 + 9 / 16, branch: 4.75, runDown: 3 }),
        row("ABS", "401", 37, { runUp: 3 + 17 / 32, branch: 4 + 21 / 32, runDown: 2 + 31 / 32 }),
      ],
    },
  },
  {
    id: "wye",
    name: "Wye (45°)",
    ends: "all hub",
    bendDeg: null,
    branchDeg: 45,
    pattern: "wye",
    drainRoles: ["H-V", "V-H", "H-H"],
    rows: {
      "1.5": [
        row("PVC", "600", 51, { runUp: 4, runDown: 1 + 1 / 8, branch: 2 + 7 / 8 }),
        row("ABS", "600", 51, { runUp: 4 + 1 / 32, runDown: 1 + 1 / 8, branch: 2 + 15 / 16 }),
      ],
      "2": [row(both, "600", 51, { runUp: 5, runDown: 1 + 3 / 8, branch: 3 + 5 / 8 })],
      "3": [row(both, "600", 51, { runUp: 6 + 5 / 8, runDown: 1 + 5 / 8, branch: 5 })],
      "4": [
        row("PVC", "600", 51, { runUp: 8.25, runDown: 1 + 7 / 8, branch: 6 + 3 / 8 }),
        row("ABS", "600", 51, { runUp: 8 + 1 / 16, runDown: 1.75, branch: 6 + 5 / 16 }),
      ],
    },
  },
  {
    id: "wye-reducing",
    name: "Wye, reducing",
    ends: "all hub",
    bendDeg: null,
    branchDeg: 45,
    pattern: "wye-reducing",
    drainRoles: ["H-V", "V-H", "H-H"],
    rows: {
      "3x2": [
        row("PVC", "601", 52, { runUp: 5, runDown: 7 / 8, branch: 4 + 5 / 8 }),
        row("ABS", "601", 52, { runUp: 5, runDown: 13 / 16, branch: 4 + 21 / 32 }),
      ],
      "3x1.5": [
        row("PVC", "601", 52, { runUp: 4.25, runDown: 0.5, branch: 4 + 5 / 16 }),
        row("ABS", "601", 52, { runUp: 4 + 3 / 16, runDown: 0.5, branch: 4 + 9 / 32 }),
      ],
      "2x1.5": [
        row("PVC", "601", 52, { runUp: 4 + 3 / 8, runDown: 11 / 16, branch: 3 + 7 / 16 }),
        row("ABS", "601", 52, { runUp: 4.25, runDown: 11 / 32, branch: 3 + 3 / 8 }),
      ],
    },
  },
  {
    id: "combo",
    name: "Combination wye and 1/8 bend",
    ends: "all hub",
    bendDeg: null,
    branchDeg: 90,
    pattern: "combo",
    drainRoles: ["H-V", "V-H", "H-H"],
    rows: {
      "1.5": [
        row("PVC", "501", 47, { runUp: 3 + 15 / 16, runDown: 3.5, branch: 3 + 15 / 16 }),
        row("ABS", "501", 47, { runUp: 3 + 7 / 8, runDown: 3.5, branch: 3 + 13 / 16 }),
      ],
      "2": [
        row("PVC", "501", 47, { runUp: 5 + 1 / 8, runDown: 4 + 7 / 16, branch: 5 + 1 / 8 }),
        row("ABS", "501", 47, { runUp: 5 + 5 / 32, runDown: 4 + 7 / 16, branch: 5 }),
      ],
      "3": [
        row("PVC", "501", 47, { runUp: 7 + 9 / 16, runDown: 6.5, branch: 7 + 9 / 16 }),
        row("ABS", "501", 47, { runUp: 7 + 17 / 32, runDown: 6 + 15 / 32, branch: 7 + 7 / 16 }),
      ],
      "4": [
        row("PVC", "501", 47, { runUp: 10, runDown: 8.5, branch: 10 }),
        row("ABS", "501", 47, { runUp: 9 + 31 / 32, runDown: 8 + 15 / 32, branch: 9 + 27 / 32 }),
      ],
    },
  },
  {
    id: "closet-bend",
    name: "Closet bend, reducing",
    ends: "hub × spigot",
    bendDeg: 90,
    branchDeg: null,
    pattern: "closet-bend",
    drainRoles: ["V-H"],
    rows: {
      // A is the inlet hub face down to the outlet centerline. B is the inlet centerline out to the spigot end.
      // The inlet hub is 4", the outlet spigot is 3".
      "3x4": [row(both, "330", 35, { centerToEnd: 5, spigotToEnd: 3 + 11 / 32 })],
    },
  },
  {
    id: "closet-flange",
    name: "Closet flange",
    ends: "hub",
    bendDeg: null,
    branchDeg: null,
    pattern: "closet-flange",
    drainRoles: ["flange"],
    rows: {
      "4x3": [
        row(both, "800", 60, {
          letters: { ringOd: 7, height: 1.25, flange: 7 / 16 },
        }),
      ],
      // Part 812 is the ABS spigot flange whose 4" tail enters the 4" hub of part 330.
      // B is the top of the plastic body (the floor) down to the spigot end. C is the metal ring above that.
      "4x4-spigot": [
        row("ABS", "812", 62, {
          letters: { ringOd: 7, spigotBelowFloor: 2 + 13 / 32, ring: 1 / 4 },
        }),
      ],
    },
  },
  {
    id: "coupling",
    name: "Coupling",
    ends: "hub × hub",
    bendDeg: null,
    branchDeg: null,
    pattern: "coupling",
    drainRoles: [],
    rows: {
      "1.5": [
        row("PVC", "100", 11, { gap: 1 / 8, overall: 1 + 9 / 16 }),
        row("ABS", "100", 11, { gap: 1 / 8, overall: 1 + 5 / 8 }),
      ],
      "2": [
        row("PVC", "100", 11, { gap: 15 / 64, overall: 1.75 }),
        row("ABS", "100", 11, { gap: 1 / 8, overall: 1 + 13 / 16 }),
      ],
      "3": [row(both, "100", 11, { gap: 3 / 16, overall: 3 + 3 / 16 })],
      "4": [row(both, "100", 11, { gap: 1 / 4, overall: 3.75 })],
    },
  },
  {
    id: "p-trap",
    name: "P-trap, solvent weld",
    ends: "hub × hub",
    bendDeg: null,
    branchDeg: null,
    pattern: "p-trap",
    drainRoles: ["trap"],
    rows: {
      "1.5": [
        row(both, "706 X", 57, {
          letters: { inletToOutletFace: 4 + 5 / 8, inletToBottom: 3 + 55 / 64, outletToBottom: 1 + 31 / 64 },
        }),
      ],
      "2": [
        row(both, "706 X", 57, {
          letters: { inletToOutletFace: 6 + 19 / 32, inletToBottom: 4.75, outletToBottom: 2.25 },
        }),
      ],
      "3": [
        row(both, "706 X", 57, {
          letters: { inletToOutletFace: 8 + 15 / 16, inletToBottom: 6 + 27 / 32, outletToBottom: 3 + 1 / 16 },
        }),
      ],
    },
  },
  {
    id: "cleanout",
    name: "Cleanout adapter and plug",
    ends: "spigot × FPT",
    bendDeg: null,
    branchDeg: null,
    pattern: "cleanout",
    drainRoles: [],
    rows: {
      "1.5": [row("PVC", "105", 16, { letters: { a: 5 / 32, b: 0.75 } })],
      "2": [
        row("PVC", "105", 16, { letters: { a: 5 / 32, b: 7 / 8 } }),
        row("ABS", "105", 16, { letters: { a: 1 / 16, b: 27 / 32 } }),
      ],
      "3": [
        row("PVC", "105", 16, { letters: { a: 7 / 32, b: 1 + 1 / 4 } }),
        row("ABS", "105", 16, { letters: { a: 7 / 32, b: 1 + 5 / 32 } }),
      ],
      "4": [
        row("PVC", "105", 16, { letters: { a: 0.25, b: 7 / 8 } }),
        row("ABS", "105", 16, { letters: { a: 7 / 32, b: 1 + 9 / 32 } }),
      ],
    },
  },
  {
    id: "bushing",
    name: "Flush bushing",
    ends: "spigot × hub",
    bendDeg: null,
    branchDeg: null,
    pattern: "bushing",
    drainRoles: [],
    rows: {
      "2x1.5": [
        row("PVC", "107", 18, { letters: { c: 3 / 16 } }),
        row("ABS", "107", 18, { letters: { c: 5 / 32 } }),
      ],
      "3x2": [
        row("PVC", "107", 18, { letters: { c: 7 / 8 } }),
        row("ABS", "107", 18, { letters: { c: 23 / 32 } }),
      ],
      "3x1.5": [
        row("PVC", "107", 18, { letters: { c: 1 } }),
        row("ABS", "107", 18, { letters: { c: 25 / 32 } }),
      ],
      "4x3": [
        row("PVC", "107", 18, { letters: { c: 0.5 } }),
        row("ABS", "107", 18, { letters: { c: 0.25 } }),
      ],
    },
  },
];

/** ASTM D2665 / Charlotte pipe table, page 7 of DC-DWV. Same OD for ABS foam-core pipe in that catalog. */
export const PIPE_OD: Record<Nominal, number> = {
  1.25: 1.66,
  1.5: 1.9,
  2: 2.375,
  3: 3.5,
  4: 4.5,
};

/**
 * Generic hub outside. Charlotte's hub table lists the socket, not the outside.
 * A quarter inch of wall on each side of the pipe barrel is the stand-in used
 * unless catalog fittings are turned on.
 */
export function hubOutsideDiameter(size: Nominal): number {
  return PIPE_OD[size] + 0.5;
}

/** Charlotte DC-DWV page 10. Diameters are the socket, in inches. Wall is the minimum. */
const HUB_SOCKET: Record<Material, Partial<Record<Nominal, { bottom: number; wall: number }>>> = {
  ABS: {
    1.5: { bottom: 1.895, wall: 0.156 },
    2: { bottom: 2.37, wall: 0.156 },
    3: { bottom: 3.495, wall: 0.218 },
    4: { bottom: 4.495, wall: 0.25 },
  },
  PVC: {
    1.5: { bottom: 1.895, wall: 0.156 },
    2: { bottom: 2.37, wall: 0.156 },
    3: { bottom: 3.495, wall: 0.218 },
    4: { bottom: 4.495, wall: 0.25 },
  },
};

/**
 * Smallest hub outside the page 10 figure allows: socket-bottom diameter plus two minimum walls.
 * Charlotte does not publish a measured hub OD. Null when that size is not in the table.
 */
export function catalogHubOutsideDiameter(size: Nominal, material: Material): number | null {
  const socket = HUB_SOCKET[material][size];
  if (!socket) return null;
  return socket.bottom + 2 * socket.wall;
}

/** Part 706 X. A, B, and C are the figure letters on page 57. */
export interface CatalogTrap {
  /** Inlet centerline to the outlet hub face. */
  inletToOutletFace: number;
  /** Inlet centerline to the outside bottom of the U. */
  inletToBottom: number;
  /** Outlet centerline to that same outside bottom. */
  outletToBottom: number;
}

export function catalogTrap(size: Nominal, material: Material): CatalogTrap | null {
  const row = sizeRow("p-trap", String(size), material);
  const face = row?.letters?.inletToOutletFace;
  const inlet = row?.letters?.inletToBottom;
  const outlet = row?.letters?.outletToBottom;
  if (face === undefined || inlet === undefined || outlet === undefined) return null;
  return { inletToOutletFace: face, inletToBottom: inlet, outletToBottom: outlet };
}

export const PIPE_OD_SOURCE = {
  ...CATALOG,
  page: 7,
  standard: "ASTM D2665 average OD column, Charlotte PVC Schedule 40 DWV pipe",
};

export function family(id: string): FittingFamily {
  const found = FITTINGS.find((f) => f.id === id);
  if (!found) throw new Error(`Unknown fitting ${id}`);
  return found;
}

export function sizeRow(id: string, key: string, material: Material): SizeRow | null {
  const fam = FITTINGS.find((f) => f.id === id);
  const rows = fam?.rows[key];
  if (!rows || rows.length === 0) return null;
  return rows.find((r) => r.material === material) ?? rows.find((r) => r.material === "both") ?? null;
}

/** Socket depth inferred from the part 100 coupling: (overall − gap) / 2. */
export function socketDepth(size: Nominal, material: Material): number {
  const coupling = sizeRow("coupling", String(size), material);
  if (!coupling?.overall || coupling.gap === undefined) {
    throw new Error(`No coupling dimensions for ${size} ${material}`);
  }
  return (coupling.overall - coupling.gap) / 2;
}

/** How much centerline a fitting leg eats past the point the pipe stops (center-to-end minus socket). */
export function layingLength(centerToEnd: number, size: Nominal, material: Material): number {
  return Math.max(0, centerToEnd - socketDepth(size, material));
}

export function holeDiameter(size: Nominal, clearanceIn: number): number {
  return PIPE_OD[size] + clearanceIn;
}
