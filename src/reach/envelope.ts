import { Vector3 } from "three";
import {
  build,
  leg,
  LINK,
  TRAP_FACE,
  RISE,
  fixedBy,
  wrap,
  RAD,
  type Part,
  type Pose,
} from "./model";
import { adopt, type Session } from "./session";

export function dimensions(p: Pose) {
  if (p.trap === null)
    throw Error("Add the rigid trap before mapping its reach.");
  const f = leg(p.angle),
    c = Math.cos(p.angle * RAD),
    s = Math.sin(p.angle * RAD);
  const K = TRAP_FACE + (p.lead ?? LINK) + f,
    D = 2 * f + p.gap,
    L = f + (p.tail ?? 0);
  // From first center to outlet: D v + L w, with v·w=c.
  const square = D * D + L * L + 2 * D * L * c;
  const base = D * c + L * c * c,
    spread = L * s * s;
  const low = base - spread,
    high = base + spread;
  const height = Math.sqrt(Math.max(0, square - low * low));
  return { K, D, L, c, s, square, base, spread, low, high, height };
}
const tolerance = 1e-8;
export function radialSection(p: Pose, z: number) {
  if (!Number.isFinite(z)) throw Error("Choose a finite elevation.");
  const { K, square, low, high, height } = dimensions(p);
  const dz = z - RISE;
  const radius = (x: number) =>
    Math.sqrt(Math.max(0, K * K + square + 2 * K * x - dz * dz));
  const last = Math.sqrt(Math.max(0, square - dz * dz));
  return {
    z,
    bottom: RISE - height,
    top: RISE + height,
    radii:
      Math.abs(dz) > height + 1e-10
        ? null
        : ([radius(low), radius(Math.max(low, Math.min(high, last)))] as [
            number,
            number,
          ]),
  };
}
function angles(value: number) {
  if (Math.abs(value) > 1 + 1e-10) return [];
  const a =
    Math.acos(
      Math.abs(1 - Math.abs(value)) < 1e-14
        ? Math.sign(value)
        : Math.max(-1, Math.min(1, value)),
    ) / RAD;
  return a === 0 || a === 180 ? [a] : [a, -a];
}
export function envelope(s: Session, point: number[]) {
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    !point.every(Number.isFinite)
  )
    throw Error("Use an XYZ point in inches.");
  const p = s.pose,
    target = new Vector3(...point),
    section = radialSection(p, target.z);
  const { K, D, L, c, s: sn, square, base, spread } = dimensions(p);
  const dz = target.z - RISE,
    rho = Math.hypot(target.x, target.y);
  const x = (rho * rho + dz * dz - K * K - square) / (2 * K);
  const bearing = Math.atan2(target.y, target.x) / RAD;
  const options: { pose: Pose; axis: number[]; miss: number }[] = [];
  const held = fixedBy(s.locks, "trap");
  let raw = 0;
  // When only the second roll remains, resolve it in the circle's own
  // plane. acos of the free projection loses precision at 0° and 180°.
  const anchored = fixedBy(s.locks, "first");
  if (anchored) {
    const m = build(p);
    const center = m.last.clone().addScaledVector(m.v, L * c);
    const vector = target.clone().sub(center);
    const component = (turn: number) =>
      vector.dot(build({ ...p, turn }).point.sub(center));
    const turn = fixedBy(s.locks, "last")
      ? p.turn
      : wrap(Math.atan2(component(90), component(0)) / RAD);
    const pose = { ...p, turn };
    const check = build(pose);
    const miss = check.point.distanceTo(target);
    if (miss <= 1e-7) options.push({ pose, axis: check.axis.toArray(), miss });
  }
  // Projection on the trap heading fixes cos(second roll). The same
  // projection gives the two azimuths; each has up to two bend planes.
  if (
    !options.length &&
    section.radii &&
    rho >= section.radii[0] - tolerance &&
    rho <= section.radii[1] + tolerance
  ) {
    for (const dh of angles((K + x) / rho)) {
      const trap = wrap(bearing + dh);
      const side =
        -target.x * Math.sin(trap * RAD) + target.y * Math.cos(trap * RAD);
      const cosine = (x - base) / spread;
      // At a limiting radius, cancellation in the axial projection can
      // split a single tangent into two indistinguishable solutions.
      const turnAngles = angles(
        Math.abs(1 - Math.abs(cosine)) < 1e-12 ? Math.sign(cosine) : cosine,
      );
      for (const t of turnAngles) {
        const turn = wrap(t);
        const h = sn * L * Math.sin(t * RAD),
          v = sn * (D + L * c * (1 - Math.cos(t * RAD)));
        const roll = wrap((Math.atan2(side, -dz) - Math.atan2(h, v)) / RAD);
        const pose = { ...p, trap, roll, turn };
        if (build(pose).point.distanceTo(target) > 1e-7) continue;
        raw++;
        // Keep exact stored values on locked joints, including the dial seam.
        if (held) pose.trap = p.trap!;
        if (anchored) continue;
        const m = build(pose),
          miss = m.point.distanceTo(target);
        if (miss > 1e-7) continue;
        if (
          options.some(
            ({ pose: q }) =>
              Math.max(
                Math.abs(wrap(q.trap! - pose.trap)),
                Math.abs(wrap(q.roll - pose.roll)),
                Math.abs(wrap(q.turn - pose.turn)),
              ) < 1e-7,
          )
        )
          continue;
        options.push({ pose, axis: m.axis.toArray(), miss });
      }
    }
  }
  const outside =
    !section.radii ||
    rho < section.radii[0] - tolerance ||
    rho > section.radii[1] + tolerance;
  return {
    point,
    radius: rho,
    section,
    held,
    options,
    status: options.length
      ? "found"
      : outside
        ? "outside"
        : raw && held
          ? "held"
          : "unresolved",
  };
}
export function chooseEnvelope(
  s: Session,
  point: number[],
  rank: number,
  pin?: Part,
) {
  const row = envelope(s, point).options[rank - 1];
  if (!Number.isInteger(rank) || !row)
    throw Error("Choose an available placement.");
  return adopt(s, row.pose, pin);
}

// A pinned trap fixes the axial projection. Mirroring only the transverse
// component preserves the picked radius and elevation, even across ±180°.
export function heldBearings(s: Session, radius: number, z: number) {
  if (!fixedBy(s.locks, "trap") || fixedBy(s.locks, "first"))
    throw Error("Hold just the trap and leave both elbows loose.");
  const p = s.pose,
    { K, square } = dimensions(p);
  const at = radialSection(p, z).radii;
  if (
    !at ||
    !Number.isFinite(radius) ||
    radius < at[0] - tolerance ||
    radius > at[1] + tolerance
  )
    return [];
  const along = (radius * radius + (z - RISE) ** 2 + K * K - square) / (2 * K);
  return angles(along / radius).flatMap((delta) => {
    const bearing = wrap(p.trap! + delta);
    const point = [
      radius * Math.cos(bearing * RAD),
      radius * Math.sin(bearing * RAD),
      z,
    ];
    const paths = envelope(s, point).options.length;
    return paths ? [{ bearing, point, paths }] : [];
  });
}

export function remainingCircle(s: Session) {
  if (!fixedBy(s.locks, "first") || fixedBy(s.locks, "last"))
    throw Error("Hold the first elbow and leave the second loose.");
  const p = s.pose,
    { L, c, s: sn } = dimensions(p),
    m = build(p);
  const center = m.last.clone().addScaledVector(m.v, L * c);
  return {
    center: center.toArray(),
    axis: m.v.toArray(),
    radius: L * sn,
    point(turn: number) {
      if (!Number.isFinite(turn)) throw Error("Choose a finite second roll.");
      return build({ ...p, turn: wrap(turn) }).point.toArray();
    },
  };
}
