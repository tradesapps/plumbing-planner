import { Vector3 } from "three";

// Closest point in an intersection of equal closed balls. At an exterior
// request the active surfaces intersect in a sphere, circle or at most two
// isolated points. If a closer point on a sphere or circle is cut off,
// another boundary is active. Always test every center, including duplicates.
export function projectBalls(goal: Vector3, centers: Vector3[], r: number) {
  if (!centers.length || !(r >= 0) || !Number.isFinite(r))
    throw Error("Supply ball centers and a finite radius.");
  const eps = 2e-12;
  const options: Vector3[] = [];
  function add(p: Vector3) {
    if (centers.every((c) => c.distanceTo(p) <= r + eps)) options.push(p);
  }
  add(goal);
  if (options.length) return goal.clone();
  for (const [i, a] of centers.entries()) {
    const radial = goal.clone().sub(a);
    if (radial.length() > r) add(radial.setLength(r).add(a));
    for (let j = i + 1; j < centers.length; j++) {
      const b = centers[j],
        u = b.clone().sub(a),
        d = u.length();
      if (!d) continue;
      if (d > 2 * r + 2 * eps) return null;
      u.divideScalar(d);
      const mid = a.clone().lerp(b, 0.5),
        rr = (r - d / 2) * (r + d / 2);
      const y = goal.clone().sub(mid);
      y.addScaledVector(u, -y.dot(u));
      if (y.length() > eps)
        add(y.setLength(Math.sqrt(Math.max(0, rr))).add(mid));
      else if (rr <= 0) add(mid);
      for (let k = j + 1; k < centers.length; k++) {
        const ac = centers[k].clone().sub(a),
          x = ac.dot(u);
        const v = ac.clone().addScaledVector(u, -x),
          h = v.length();
        if (h <= 1e-14) continue;
        v.divideScalar(h);
        const w = (ac.lengthSq() - d * x) / (2 * h);
        const hub = mid.clone().addScaledVector(v, w);
        if (hub.distanceTo(a) > r + eps) continue;
        const z = Math.sqrt(Math.max(0, rr - w * w));
        const n = u.clone().cross(v).normalize();
        add(hub.clone().addScaledVector(n, z));
        add(hub.clone().addScaledVector(n, -z));
      }
    }
  }
  return (
    options.sort(
      (a, b) => a.distanceToSquared(goal) - b.distanceToSquared(goal),
    )[0] ?? null
  );
}
