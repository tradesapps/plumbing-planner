import type { Vec3 } from "../types";

/**
 * Lane 3 PortNetwork / Lane3Site coordinates are the planner's internal inches:
 * X along the wall, Y up, Z across the plan. They are not CAD Z-up feet.
 *
 * src/scene.ts draws that same internal frame by swapping Y and Z for Three.js
 * (X stays X, Three Y is plan depth, Three Z is height). This module is the
 * single mapping the viewer uses so pipes, openings, and framing share one
 * origin with the existing 3D scene.
 */
export interface ScenePoint {
  x: number;
  y: number;
  z: number;
}

export function isFinitePoint(point: Partial<Vec3> | undefined): point is Vec3 {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

/** Internal / Lane 3 inches → Three.js display inches. Matches scene.ts `disp`. */
export function lane3ToScene(point: Vec3): ScenePoint {
  return { x: point.x, y: point.z, z: point.y };
}

/** Inverse of `lane3ToScene`. */
export function sceneToLane3(point: ScenePoint): Vec3 {
  return { x: point.x, y: point.z, z: point.y };
}

export function sameScenePoint(a: ScenePoint, b: ScenePoint, eps = 1e-9): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps && Math.abs(a.z - b.z) <= eps;
}
