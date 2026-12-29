import { Vector3 as V } from "three";
export type Line = { slope: number; offset: number };
export type Ball = { point: V; axis: V };
const guard = 2e-10;
// For any nonnegative weights and outward directions n:
//  sum w n·(goal - center(cut)) - r sum w <= |sum w n| |goal - fit|.
// Tight directions come from the active surfaces at the sampled cut.
// Approximate normals or weights weaken the bound but keep its sign valid.
export function support(goal: V, p: V, balls: Ball[], cut: number, r: number) {
  const delta = goal.clone().sub(p);
  const active = balls.filter((a) => p.distanceTo(a.point) >= r - 1e-8);
  const normals = active.map((a) => {
    const n = p.clone().sub(a.point);
    return (n.lengthSq() ? n : delta.clone()).normalize();
  });
  let best: Line = { slope: 0, offset: 0 };
  function use(ids: number[], weights: number[]) {
    const n = new V();
    let value = 0,
      slope = 0;
    const scale = weights.reduce((z, x) => z + Math.max(x, 0), 0);
    if (!scale || !Number.isFinite(scale)) return;
    for (const [i, k] of ids.entries()) {
      const w = Math.max(0, weights[i]) / scale;
      const a = active[k],
        v = normals[k];
      n.addScaledVector(v, w);
      value += w * (v.dot(goal.clone().sub(a.point)) - r);
      slope -= w * v.dot(a.axis);
    }
    const len = n.length();
    if (len < 1e-7) return;
    value = (value - guard) / len;
    slope /= len;
    if (value > best.offset + best.slope * cut)
      best = { slope, offset: value - slope * cut };
  }
  for (const [i, a] of normals.entries()) {
    use([i], [1]);
    for (let j = i + 1; j < normals.length; j++) {
      const b = normals[j],
        h = a.dot(b);
      // Least squares fit of delta to the pair. Common denominator cancels.
      use(
        [i, j],
        [delta.dot(a) - h * delta.dot(b), delta.dot(b) - h * delta.dot(a)],
      );
      const ab = a.clone().cross(b);
      for (let k = j + 1; k < normals.length; k++) {
        const c = normals[k],
          sign = Math.sign(c.dot(ab));
        use(
          [i, j, k],
          [
            sign * delta.dot(b.clone().cross(c)),
            sign * delta.dot(c.clone().cross(a)),
            sign * delta.dot(ab),
          ],
        );
      }
    }
  }
  return best;
}
// Minimize a convex envelope of affine lower bounds. The active line at
// the final probe also bounds the value on the whole remaining bracket.
export function floorPoint(lines: Line[], lo: number, hi: number) {
  let lower = 0,
    cut = lo;
  for (let i = 0; i < 56; i++) {
    cut = (lo + hi) / 2;
    const b = lines.reduce((a, l) =>
      l.offset + l.slope * cut > a.offset + a.slope * cut ? l : a,
    );
    lower = Math.max(
      lower,
      b.offset + b.slope * (b.slope < 0 ? hi : lo) - guard,
    );
    if (b.slope === 0) break;
    if (b.slope < 0) lo = cut;
    else hi = cut;
  }
  return { lower, cut };
}
