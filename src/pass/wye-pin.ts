import { Vector3 } from "three";
import {
  branchStudy,
  branchPacket,
  type BranchStudy,
  type BranchRow,
} from "./fixed-b";

export type WyePin = { center: Vector3; axis: Vector3; stop: Vector3 };
export function pinFor(r: BranchRow): WyePin {
  const f = r.t.q.row.fixed.fitting!;
  return {
    center: f.join.clone(),
    axis: f.branch.clone(),
    stop: f.branchStop.clone(),
  };
}
const c = Math.SQRT1_2;
const angle = (p: Vector3) => (Math.atan2(p.z, p.x) * 180) / Math.PI;
export function solvePin(s: BranchStudy, pin: WyePin, held: boolean) {
  const { axis, center, stop } = pin;
  if (!(
    Math.abs(axis.length() - 1) < 1e-11 &&
    Math.abs(axis.y - c) < 1e-11 &&
    center.clone().addScaledVector(axis, -3.44).distanceTo(stop) < 1e-10 &&
    Math.hypot(center.x - 36, center.z - 1.53125) < 1e-10
  ))
    throw Error("Expected a vertical 601 and rigid 45 degree branch");
  const first = s.site.base.row.fixed.start
    .clone()
    .add(new Vector3(0, 1.13, 0));
  const third = stop.clone().addScaledVector(axis, -1.88);
  const D = third.clone().sub(first);
  const az = axis.clone().setY(0).normalize();
  const along = D.dot(az);
  const ratio = Math.abs(D.z * az.x - D.x * az.z) / along;
  // With the opposite hand, the exit heading bisects the two
  // diagonals. Both plan vectors point at least phi from az.
  const sy = 1 / Math.sqrt(2305);
  const floor = Math.sqrt((2 * sy) / (1 - sy));
  if (!(along > 0 && ratio < floor - 1e-9))
    throw Error("Mirror hand still open");
  // With the same hand the two diagonals are parallel. Project out
  // the vertical-plane component to recover the outgoing run.
  const normal = D.clone().cross(axis).length();
  const spacing = D.dot(axis) - normal;
  const cut = spacing - 2.26;
  const out = D.clone().addScaledVector(axis, -spacing).normalize();
  const rise = (12 * out.y) / Math.hypot(out.x, out.z);
  if (!(
    normal > 1 &&
    cut >= 4.375 &&
    cut <= 4.875 &&
    rise >= 0.25 - 1e-12 &&
    rise <= 0.26 + 1e-12
  ))
    throw Error("Outside this pitch or cut study");
  const requested = center.y - s.datum;
  if (Math.abs(requested) > 0.125 + 1e-12)
    throw Error("Outside junction study");
  const shift = Math.max(-0.125, Math.min(0.125, requested));
  const row = s.at(shift, held, Math.max(0.25, Math.min(0.26, rise)));
  const h = row.t.q.row.fixed;
  const residual = Math.max(
    Math.abs(row.cut - cut),
    h.mid.distanceTo(axis),
    h.out.distanceTo(out),
    row.station.distanceTo(center),
    h.fitting!.branchStop.distanceTo(stop),
    h.fitting!.branch.distanceTo(axis),
  );
  if (!(residual < 1e-10)) throw Error("Could not reproduce all stops");
  return { pin, row, ratio, floor, cut, rise, residual, bearing: angle(axis) };
}
export function pinComparison(s: BranchStudy, held: boolean) {
  const baseline = pinFor(s.at(0, held, 0.25));
  const planned = pinFor(s.at(0, held, 0.257));
  const a = solvePin(s, baseline, held);
  const b = solvePin(s, planned, held);
  return {
    a,
    b,
    rotation: b.bearing - a.bearing,
    displacement: planned.stop.distanceTo(baseline.stop),
  };
}
export function pinnedPacket(held: boolean, which: "a" | "b") {
  const result = pinComparison(branchStudy(), held)[which];
  const data = branchPacket(result.row.shift, held, result.row.pitch);
  return {
    ...data,
    pins: { ...data.pins, wye: result.pin },
    scope:
      "Rigid pinned wye, branch direction and side socket. Geometry only. Same 323 and two 45s across 0.25 to 0.26 inch per foot. Framing, installation sequence and physical fitting shapes unverified.",
  };
}
