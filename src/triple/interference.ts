import { Vector3 as V } from "three";
import type { reconstruct } from "./check";
type Assembly = ReturnType<typeof reconstruct>;
export type Solid = { a: V; b: V; axis?: V; r: number };
const cylinder = (a: V, b: V, axis: V, r: number): Solid => ({ a, b, axis, r });
function upper(parts: Solid[], dir: V) {
  let h = -Infinity;
  for (const { a, b, axis, r } of parts) {
    const radial = axis
      ? r * Math.sqrt(Math.max(0, 1 - axis.dot(dir) ** 2))
      : r;
    h = Math.max(h, a.dot(dir) + radial, b.dot(dir) + radial);
  }
  return h;
}
// A separating plane along any tested direction suffices to establish
// clearance of these assumed profiles. Its absence is inconclusive.
export function separation(r: Assembly) {
  const pieces: Solid[][] = [],
    names: string[] = [];
  for (const [i, u] of r.axes.entries()) {
    pieces.push([cylinder(r.starts[i], r.ends[i], u, 1.1875)]);
    names.push("Pipe " + (i + 1));
    if (i === 3) continue;
    const v = r.axes[i + 1],
      o = r.centers[i];
    pieces.push([
      { a: o, b: o, r: 1.5 },
      cylinder(o, r.ends[i].clone().addScaledVector(u, -0.75), u, 1.5),
      cylinder(o, r.starts[i + 1].clone().addScaledVector(v, 0.75), v, 1.5),
    ]);
    names.push("Bend " + (i + 1));
  }
  return separateNonNeighbors(pieces, names, r.axes);
}

export function separateNonNeighbors(
  pieces: Solid[][],
  names: string[],
  axes: V[],
) {
  let margin = Infinity,
    pair = ["", ""];
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 2; j < pieces.length; j++) {
      // Neighboring pipe/fitting insertion is intentional. Check every
      // other combination, including the two pipes meeting one elbow.
      const a = pieces[i],
        b = pieces[j];
      const candidates = [...axes];
      for (const u of axes)
        for (const v of axes) candidates.push(u.clone().add(v));
      for (const p of a)
        for (const q of b) {
          for (const s of [p.a, p.b])
            for (const t of [q.a, q.b]) candidates.push(t.clone().sub(s));
        }
      let best = -Infinity;
      for (const n of candidates) {
        if (n.lengthSq() < 1e-12) continue;
        const axis = n.clone().normalize(),
          back = axis.clone().negate();
        best = Math.max(
          best,
          -upper(a, axis) - upper(b, back),
          -upper(a, back) - upper(b, axis),
        );
      }
      if (best < margin) {
        margin = best;
        pair = [names[i], names[j]];
      }
    }
  return { margin, pair, separate: margin >= 1e-7 };
}
