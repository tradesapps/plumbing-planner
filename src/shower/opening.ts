import { Vector3 as V } from "three";

export interface Bore {
  id: string;
  center: { x: number; y: number; z: number };
  diameterIn: number;
}

// Horizontal slice of an infinite, tilted circular pipe is an ellipse.
// Farthest point from the bore center, with the ellipse aligned to local X.
// Maximize |offset + (a cos t, b sin t)|. By symmetry both terms have the
// sign of the offset. The derivative in cos t has at most one interior root
// from + to - (and is concave on [0,1]).
export function outerRadius(dx: number, dz: number, a: number, b: number) {
  const x = Math.abs(dx),
    z = Math.abs(dz);
  if (a === b) return Math.hypot(x, z) + a;
  if (z === 0) return x + a;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 64; i++) {
    const c = (lo + hi) / 2,
      s = Math.sqrt((1 - c) * (1 + c));
    if ((a * x + (a * a - b * b) * c) * s > b * z * c) lo = c;
    else hi = c;
  }
  const c = (lo + hi) / 2;
  return Math.max(
    Math.hypot(x, z + b),
    Math.hypot(x + a, z),
    Math.hypot(x + a * c, z + b * Math.sqrt((1 - c) * (1 + c))),
  );
}

export function crossing(point: V, direction: V, midY: number) {
  if (Math.abs(direction.y) < 1e-10)
    throw Error("Pipe does not cross the deck.");
  return point
    .clone()
    .addScaledVector(direction, (midY - point.y) / direction.y);
}

export function inspectBore(
  bore: Bore,
  thickness: number,
  point: V,
  direction: V,
  od: number,
  extraDiameter: number,
) {
  const center = new V().copy(bore.center);
  const axis = direction.clone().normalize();
  const pierce = crossing(point, axis, center.y);
  const slope = new V(axis.x, 0, axis.z);
  const cosine = Math.abs(axis.y);
  const major = slope.lengthSq() === 0 ? new V(1, 0, 0) : slope.normalize();
  const minor = new V(-major.z, 0, major.x);
  // The maximum over slab thickness occurs on a boundary plane by convexity.
  const required = (d: number) =>
    2 *
    Math.max(
      ...[-1, 1].map((sign) => {
        const delta = crossing(
          point,
          axis,
          center.y + (sign * thickness) / 2,
        ).sub(center);
        return outerRadius(
          delta.dot(major),
          delta.dot(minor),
          d / (2 * cosine),
          d / 2,
        );
      }),
    );
  const physical = required(od),
    target = required(od + extraDiameter);
  return {
    bore,
    od,
    pierce,
    physical,
    required: target,
    diameterMargin: bore.diameterIn - target,
    radialGap: (bore.diameterIn - physical) / 2,
    centeredMinimum:
      (od + extraDiameter) / cosine +
      (thickness * Math.hypot(axis.x, axis.z)) / cosine,
    centerShift: pierce.distanceTo(center),
  };
}
