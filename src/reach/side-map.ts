import { Vector3 } from "three";
import { heldRegion } from "./held-cuts";
import { goalAxis } from "./outlet-cone";
import { build } from "./model";
import type { Session } from "./session";
import type { Errors } from "./two-error";
import type { TwoRequest } from "./two-cuts";

export type Offset = [number, number];
export function targetPlane(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
) {
  const normal = goalAxis(r);
  if (!normal) throw Error("Set a direction for sideways moves.");
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    !point.every(Number.isFinite)
  )
    throw Error("Supply the target XYZ.");
  const origin = new Vector3(...point);
  const horizontal = new Vector3(0, 0, 1).cross(normal);
  if (horizontal.length() < 1e-10) horizontal.set(0, 1, 0).cross(normal);
  horizontal.normalize();
  const up = normal.clone().cross(horizontal).normalize();
  const current = build(s.pose).tailCut;
  const frame = {
    origin: point,
    normal: normal.toArray(),
    horizontal: horizontal.toArray(),
    up: up.toArray(),
  };
  function locate(offset: Offset) {
    if (
      !Array.isArray(offset) ||
      offset.length !== 2 ||
      !offset.every(Number.isFinite)
    )
      throw Error("Give finite sideways and up offsets.");
    const target = origin
      .clone()
      .addScaledVector(horizontal, offset[0])
      .addScaledVector(up, offset[1])
      .toArray();
    const { span, failure, choice, denominator, witness } = heldRegion(
      s,
      target,
      r,
      e,
    );
    if (!span)
      return { kind: "miss" as const, target, span, failure, replay: null };
    const keep =
      current !== null &&
      current >= span[0] - 1e-12 &&
      current <= span[1] + 1e-12;
    const kind = keep
      ? "keep"
      : denominator === 16
        ? "tape"
        : denominator
          ? "fine"
          : "continuous";
    return {
      kind,
      target,
      span,
      failure,
      replay: () => witness(keep ? current : choice),
    } as const;
  }
  function probe(offset: Offset) {
    const { replay, ...result } = locate(offset);
    return { ...result, offset, choice: replay?.() ?? null };
  }
  return { frame, probe, locate };
}
export function sideMap(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
  step: number,
  radius: number,
  probe: Offset,
) {
  if (
    !Number.isFinite(step) ||
    step <= 0 ||
    !Number.isInteger(radius) ||
    radius < 1 ||
    radius > 24
  )
    throw Error("Choose a positive step and integer radius from 1 to 24.");
  const plane = targetPlane(s, point, r, e);
  const selected = plane.probe(probe);
  const counts = { keep: 0, tape: 0, fine: 0, continuous: 0, miss: 0 };
  const rows: (keyof typeof counts)[][] = [];
  for (let y = radius; y >= -radius; y--) {
    const row: (keyof typeof counts)[] = [];
    for (let x = -radius; x <= radius; x++) {
      const { kind } = plane.locate([x * step, y * step]);
      counts[kind]++;
      row.push(kind);
    }
    rows.push(row);
  }
  return {
    frame: plane.frame,
    step,
    radius,
    counts,
    rows,
    selected,
    coverage:
      "Samples only, top row is positive up. Off-grid targets need a separate probe.",
  };
}
