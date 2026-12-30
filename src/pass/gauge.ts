import { Vector3 as V } from "three";
import { outerRadius } from "../shower/opening";
import type { Riser } from "./riser";

// Differences from the pipe center on the two horizontal faces.
// One straight drilled cylinder, with diameter normal to its own axis.
export type Shift = { x: number; z: number };
export type Reading = { bottom: Shift; top: Shift; diameter: number };
export const centered: Reading = {
  bottom: { x: 0, z: 0 },
  top: { x: 0, z: 0 },
  diameter: 2.125,
};
export function translated(m: Reading, x: number, z: number): Reading {
  const move = (p: Shift) => ({ x: p.x + x, z: p.z + z });
  return { ...m, bottom: move(m.bottom), top: move(m.top) };
}
const shift = (v: V, r: Shift) => v.clone().add(new V(r.x, 0, r.z));
const pipeRadius = 0.95,
  allowance = 0.0625;
export function gauge(t: Riser, m: Reading) {
  if (!t.pass) throw Error("Use a replayable upright trial");
  if (
    ![m.bottom.x, m.bottom.z, m.top.x, m.top.z, m.diameter].every(
      Number.isFinite,
    ) ||
    !(m.diameter > 0)
  )
    throw Error("Check both readings and diameter");
  const { lower, upper, h } = t.trial,
    { up } = h,
    { bay, wall } = h.low;
  const bottom = shift(lower, m.bottom),
    top = shift(upper, m.top);
  const n = top.clone().sub(bottom).normalize();
  const ex = new V(n.y, -n.x, 0).normalize(),
    ez = ex.clone().cross(n);
  // In an end view of the bore, its boundary is a circle. Project
  // horizontal pipe sections to this plane. Columns a,b map a unit circle.
  const plan = new V(up.x, 0, up.z);
  if (plan.lengthSq() === 0) plan.setX(1);
  plan.normalize();
  const a = plan.clone().divideScalar(up.y),
    b = new V(-plan.z, 0, plan.x);
  const ax = ex.dot(a),
    az = ez.dot(a),
    bx = ex.dot(b),
    bz = ez.dot(b);
  // Eigenvectors of M M^T give the principal directions and the
  // singular values give the two radii for a unit pipe.
  const xx = ax * ax + bx * bx,
    zz = az * az + bz * bz,
    xz = ax * az + bx * bz;
  const phi = Math.atan2(2 * xz, xx - zz) / 2;
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const major = Math.hypot(ax * c + az * s, bx * c + bz * s);
  const minor = Math.hypot(az * c - ax * s, bz * c - bx * s);
  const radius = m.diameter / 2;
  const face = (p: Shift) => {
    const dx = -(ex.x * p.x + ex.z * p.z),
      dz = -(ez.x * p.x + ez.z * p.z);
    const margin = (r: number) =>
      radius -
      outerRadius(c * dx + s * dz, c * dz - s * dx, major * r, minor * r);
    return {
      dx,
      dz,
      physical: margin(pipeRadius),
      reserve: margin(pipeRadius + allowance),
    };
  };
  const under = face(m.bottom),
    over = face(m.top);
  const physical = Math.min(under.physical, over.physical),
    reserve = Math.min(under.reserve, over.reserve);
  const edge =
    Math.min(top.z, bottom.z, wall.face - top.z, wall.face - bottom.z) -
    radius * Math.hypot(1, n.z / n.y);
  const seat =
    Math.min(...bay.studs.map((x) => Math.abs(x - top.x))) -
    bay.studWidth / 2 -
    radius * Math.hypot(1, n.x / n.y);
  const frame = Math.min(edge, seat);
  const status =
    frame < -1e-10
      ? "frame"
      : physical < -1e-10
        ? "contact"
        : reserve < -1e-10
          ? "allowance"
          : "clear";
  return {
    m,
    bottom,
    top,
    n,
    phi,
    major,
    minor,
    radius,
    under,
    over,
    physical,
    reserve,
    frame,
    edge,
    seat,
    status,
  };
}
export type Gauge = ReturnType<typeof gauge>;
// If the two readings share a datum error, the tilt does not change.
// Convexity puts worst distance at a translation corner. Include every
// stud on both sides of the translation interval, even if crossed.
export function uncertainty(t: Riser, m: Reading, error: number) {
  if (!(Number.isFinite(error) && error >= 0))
    throw Error("Check reading error");
  const q = gauge(t, m);
  const cases = [-error, error].flatMap((x) =>
    [-error, error].map((z) => gauge(t, translated(m, x, z))),
  );
  const physical = Math.min(...cases.map((a) => a.physical));
  const reserve = Math.min(...cases.map((a) => a.reserve));
  const frame = q.frame - error;
  return { physical, reserve, frame };
}
export function capacity(t: Riser, m: Reading) {
  const limit = (field: "physical" | "reserve") => {
    const safe = (w: number) => {
      const q = uncertainty(t, m, w);
      return Math.min(q.frame, q[field]) >= 0;
    };
    if (!safe(0)) return null;
    let l = 0,
      r = m.diameter;
    for (let i = 0; i < 38; i++) {
      const mid = (l + r) / 2;
      if (safe(mid)) l = mid;
      else r = mid;
    }
    return l;
  };
  return { physical: limit("physical"), reserve: limit("reserve") };
}
