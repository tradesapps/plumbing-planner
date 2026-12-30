import bim from "./bim.json";
import earlier from "../shower/bim.json";

export type Source = "print" | "revit";
export type Dimensions = {
  source: Source;
  trap: number;
  trapOffset: number;
  branch: number;
  down: number;
  up: number;
  socket: number;
  wye: { run: number; down: number; side: number };
};
export function dimensions(source: Source): Dimensions {
  // Distances in inches from the virtual axis intersection to pipe stops.
  // No fitting shell, pitch, bend spring or field insertion inferred.
  if (source === "print")
    return {
      source,
      trap: 6 + 19 / 32,
      trapOffset: 4.75 - 2.25,
      branch: 2 + 5 / 16,
      down: 2 + 5 / 16,
      up: 3 + 19 / 32 - (2 + 5 / 16),
      socket: 0.75,
      wye: { run: 5, down: 1 + 3 / 8, side: 3 + 5 / 8 },
    };
  const tee = bim["400"].row,
    trap = earlier["706X"].row,
    wye = bim["600"].row;
  return {
    source,
    trap: trap.A,
    trapOffset: trap.B - trap.C,
    branch: tee.A,
    down: tee.A,
    up: tee.B - tee.A,
    socket: tee.HL,
    wye: { run: wye.A, down: wye.B, side: wye.C },
  };
}
export const catalogRecord = [
  ["300", "2", 26, "A", 2.25, bim["300"].row.A],
  ["300", "2", 10, "socket", 0.75, bim["300"].row["Hub Length"]],
  ["304", "2", 29, "A", 3.25, bim["304"].row.A],
  ["400", "2", 36, "A", 2.3125, bim["400"].row.A],
  ["400", "2", 36, "B", 3.59375, bim["400"].row.B],
  ["600", "2", 51, "A", 5, bim["600"].row.A],
  ["600", "2", 51, "B", 1.375, bim["600"].row.B],
  ["600", "2", 51, "C", 3.625, bim["600"].row.C],
  ["601", "3 × 3 × 2", 52, "A", 5, bim["601"].row.A],
  ["601", "3 × 3 × 2", 52, "B", 0.8125, bim["601"].row.B],
  ["601", "3 × 3 × 2", 52, "C", 4.65625, bim["601"].row.C],
  ["706X", "2", 57, "A", 6.59375, earlier["706X"].row.A],
  ["706X", "2", 57, "B−C", 2.5, earlier["706X"].row.B - earlier["706X"].row.C],
] as const;
