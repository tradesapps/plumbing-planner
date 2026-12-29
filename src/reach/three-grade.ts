import type { Vector3 } from "three";
import { build, type Pose } from "./model";

export function fallThreshold(minimum: number) {
  if (!Number.isFinite(minimum) || minimum < 0)
    throw Error("Use a nonnegative minimum fall in inches per foot.");
  return -minimum / Math.hypot(minimum, 12);
}
export function gradeOf(direction: Vector3) {
  const h = Math.hypot(direction.x, direction.y);
  if (h < 1e-12)
    return direction.z < 0
      ? ("vertical down" as const)
      : ("vertical up" as const);
  return (-12 * direction.z) / h;
}
export function checkGrade(p: Pose, limit: number) {
  const { v, axis } = build(p);
  return axis.z > limit + 1e-12
    ? "outlet fall"
    : v.z > limit + 1e-12
      ? "connector fall"
      : undefined;
}
export function fallReport(axis: Vector3, minimum?: number) {
  const u = axis.clone().normalize();
  const outlet = gradeOf(u);
  return {
    minimum: minimum ?? null,
    outlet,
    blocked: minimum !== undefined && u.z > fallThreshold(minimum) + 1e-12,
    scope:
      "Connector and outlet in in/ft, positive down. Trap link remains level.",
  };
}
