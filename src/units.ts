import type { Project, Vec3 } from "./types";

/** CAD-style point. X and Y are plan feet, Z is height in feet, Z up. */
export interface CadPoint {
  xFt: number;
  yFt: number;
  zFt: number;
}

/**
 * Top of the subfloor in internal inches (Y up).
 * The on-screen origin sits on this plane: CAD Z = 0 is this elevation.
 */
export function subfloorTopIn(project: Pick<Project, "floor" | "subfloorIn">): number {
  return project.floor.topIn + project.subfloorIn;
}

/**
 * Internal inches are Y-up: X along the wall, Z across the plan, Y vertical.
 * CAD feet are Z-up: X stays X, CAD Y is internal Z, CAD Z is height above the subfloor.
 */
export function cadToInternal(point: CadPoint, subfloorTop = 0): Vec3 {
  return {
    x: point.xFt * 12,
    y: subfloorTop + point.zFt * 12,
    z: point.yFt * 12,
  };
}

export function internalToCad(point: Vec3, subfloorTop = 0): CadPoint {
  return {
    xFt: point.x / 12,
    yFt: point.z / 12,
    zFt: (point.y - subfloorTop) / 12,
  };
}

/**
 * Feet as a decimal (`3.5`, `12`) or feet-and-inches (`3'6"`, `3' 6"`, `6"`, `3'`).
 * A bare number is decimal feet, because every coordinate field is labeled in feet.
 */
export function parseFeet(input: string): number | null {
  const raw = input
    .trim()
    .replace(/[′’]/g, "'")
    .replace(/[″“”]/g, '"');
  if (!raw) return null;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (!raw.includes("'") && !raw.includes('"')) return null;
  const match = raw.match(
    /^([+-])?\s*(?:(\d+(?:\.\d+)?)\s*')?\s*(?:(\d+(?:\.\d+)?)(?:\s+(\d+)\s*\/\s*(\d+))?\s*"?)?\s*$/,
  );
  if (!match) return null;
  if (match[2] === undefined && match[3] === undefined) return null;
  const sign = match[1] === "-" ? -1 : 1;
  const feet = match[2] === undefined ? 0 : Number(match[2]);
  let inches = match[3] === undefined ? 0 : Number(match[3]);
  if (match[4] !== undefined && match[5] !== undefined) {
    const denom = Number(match[5]);
    if (denom === 0) return null;
    inches += Number(match[4]) / denom;
  }
  if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
  return sign * (feet + inches / 12);
}
