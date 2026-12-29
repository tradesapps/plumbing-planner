import { Vector3 as V } from "three";
import type { Job, Pipe } from "./layout";

export type Barrel<K extends string = Pipe["id"]> = Pick<
  Pipe,
  "a" | "z" | "od"
> & { id: K };
const clamp = (s: number) => Math.min(1, Math.max(0, s));
function onSegment(a: V, d: V, p: V) {
  const t = d.lengthSq() ? clamp(p.clone().sub(a).dot(d) / d.lengthSq()) : 0;
  return a.clone().addScaledVector(d, t);
}

// Minimize distance on [0,1]². A minimum occurs on an edge or on the
// common normal to the two infinite axes, if that normal hits both segments.
export function closest(a: V, b: V, c: V, d: V) {
  const u = b.clone().sub(a),
    v = d.clone().sub(c),
    delta = c.clone().sub(a);
  const cross = u.clone().cross(v),
    det = cross.lengthSq();
  const pairs: [V, V][] = [
    [a, onSegment(c, v, a)],
    [b, onSegment(c, v, b)],
    [onSegment(a, u, c), c],
    [onSegment(a, u, d), d],
  ];
  if (det > 0) {
    const s = delta.clone().cross(v).dot(cross) / det;
    const t = delta.clone().cross(u).dot(cross) / det;
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1)
      pairs.push([
        a.clone().addScaledVector(u, s),
        c.clone().addScaledVector(v, t),
      ]);
  }
  return pairs.reduce((best, p) =>
    p[0].distanceToSquared(p[1]) < best[0].distanceToSquared(best[1])
      ? p
      : best,
  );
}

// Project the full OD cylinder including embedded ends. Separating planes
// give lower bounds even when the closest points are near a flat end cap.
// Failing a conservative bound is not proof of a collision.
export function project(p: Barrel<string>, unit: V) {
  const start = p.a.dot(unit),
    end = p.z.dot(unit);
  const d = p.z.clone().sub(p.a);
  const radius =
    d.lengthSq() === 0
      ? p.od / 2
      : (p.od / 2) * d.normalize().cross(unit).length();
  return {
    lo: Math.min(start, end) - radius,
    hi: Math.max(start, end) + radius,
  };
}

export function separate<K extends string>(p: Barrel<K>, q: Barrel<K>) {
  const [x, y] = closest(p.a, p.z, q.a, q.z);
  const a = p.z.clone().sub(p.a).normalize(),
    b = q.z.clone().sub(q.a).normalize();
  const n = y.clone().sub(x).normalize();
  const directions = [n, a, b, a.clone().cross(b).normalize()];
  let low = -Infinity,
    normal = n;
  for (const u of directions) {
    if (u.lengthSq() < 0.99) continue;
    const r = project(p, u),
      s = project(q, u);
    const gap = Math.max(r.lo - s.hi, s.lo - r.hi);
    if (gap > low) {
      low = gap;
      normal = u;
    }
  }
  return { first: p.id, last: q.id, lower: low, normal };
}

const up = new V(0, 1, 0);
export function clearances(pipes: Pipe[], site: Job["site"]) {
  const needed = site.pipeClearanceIn;
  const pairs = pipes
    .flatMap((a, i) => pipes.slice(i + 1).map((b) => separate(a, b)))
    .sort((a, b) => a.lower - b.lower);
  const slab = site.members[0].box;
  // Only the declared crossing pipes use a bore. Other barrels have to be
  // above or below the deck. Treat the deck as infinite in plan conservatively.
  const below = pipes
    .filter((p) => p.id !== "drop" && p.id !== "vent")
    .map((p) => {
      const range = project(p, up);
      return {
        id: p.id,
        lower: Math.max(slab.min.y - range.hi, range.lo - slab.max.y),
      };
    })
    .sort((a, b) => a.lower - b.lower);
  return { pairs, below, needed };
}
