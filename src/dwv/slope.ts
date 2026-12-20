import type { ProfileId } from "../types";

export const QUARTER_PER_FOOT = 0.25;
export const EIGHTH_PER_FOOT = 0.125;
export const GRADE_EPSILON = 1e-9;

/** UPC 708.1's reduced grade applies only to 4-inch and larger pipe, with approval. */
export function drainMinimum(profile: ProfileId, size: number): number {
  return profile === "irc" && size >= 3 ? EIGHTH_PER_FOOT : QUARTER_PER_FOOT;
}

/** Route generation must not turn a lower UPC preference into a lower required grade. */
export function designGrade(project: { profile: ProfileId; slopeInPerFt: number }): number {
  return project.profile === "upc-wa" ? Math.max(project.slopeInPerFt, QUARTER_PER_FOOT) : project.slopeInPerFt;
}
