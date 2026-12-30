import { Vector3 as V } from "three";
import type { Challenge } from "./return-batch";
import type { measure } from "./height-range";
type Base = ReturnType<typeof measure>;

// All axes and stop lengths are fixed. A point with index k moves by
// the sum of the first k changes of cut length along the pipe axes.
type Point = { p: V; k: number; u?: V; r: number };
export type Limit = { slack: number; gradient: number[]; name: string };
export type Plane = { i: number; j: number; n: number[] };
function project(a: Point, d: V) {
  const t = a.u?.dot(d) ?? 0;
  return a.p.dot(d) + a.r * Math.sqrt(Math.max(0, 1 - t * t));
}
function extent(points: Point[], n: V) {
  return Math.max(...points.map((a) => project(a, n)));
}
export function planes(q: Challenge, base: Base, exposure = 0.25) {
  const { starts, ends, axes, centers } = base.check;
  const count = axes.length;
  const limits: Limit[] = [],
    normals: Plane[] = [];
  const linear = (k: number, n: V) =>
    axes.map((u, i) => (i < k ? n.dot(u) : 0));
  const x = new V(1, 0, 0),
    y = new V(0, 1, 0);
  const walls: [V, number, string][] = [
    [x, 43.25, "right joist"],
    [x.clone().negate(), -28.75, "left joist"],
    [y, -0.75, "deck"],
    [y.clone().negate(), 12, "bottom"],
  ];
  const pieces: Point[][] = [];
  for (const [i, u] of axes.entries()) {
    limits.push({
      name: "cut " + (i + 1),
      slack:
        base.build.cuts[i] -
        (i === 0 ? 1.5 : i === count - 1 ? 0.75 : 1.5 + exposure),
      gradient: axes.map((_, j) => Number(j === i)),
    });
    pieces.push([
      { p: starts[i], k: i, r: 1.1875, u },
      { p: ends[i], k: i + 1, r: 1.1875, u },
    ]);
    if (i === count - 1) break;
    const v = axes[i + 1],
      k = i + 1;
    pieces.push([
      { p: centers[i], k, r: 1.5 },
      { p: ends[i].clone().addScaledVector(u, -0.75), k, u, r: 1.5 },
      { p: starts[k].clone().addScaledVector(v, 0.75), k, u: v, r: 1.5 },
    ]);
  }
  // Plumb pipe is in its own opening. All other profiles stay below deck.
  for (const piece of pieces.slice(1))
    for (const pt of piece)
      for (const [n, b, name] of walls) {
        limits.push({
          slack: b - project(pt, n),
          gradient: linear(pt.k, n).map((v) => -v),
          name,
        });
      }
  if (q.gate) {
    const g = linear(2, x);
    limits.push(
      { name: "window left", slack: centers[1].x - q.gate.left, gradient: g },
      {
        name: "window right",
        slack: q.gate.right - centers[1].x,
        gradient: g.map((v) => -v),
      },
    );
  }
  const directions = axes.concat(
    axes.flatMap((u, i) =>
      axes.slice(i + 1).map((v) => u.clone().add(v).normalize()),
    ),
  );
  for (const [i, a] of pieces.entries())
    for (let j = i + 2; j < pieces.length; j++) {
      const b = pieces[j];
      // Every ordered support pair must stay apart along one common
      // normal. The actual separating plane may translate with the job.
      let best = -Infinity,
        dir = x;
      for (const d of directions)
        for (const sign of [1, -1]) {
          const n = d.clone().multiplyScalar(sign);
          const gap = -extent(a, n) - extent(b, n.clone().negate());
          if (gap > best) {
            best = gap;
            dir = n;
          }
        }
      normals.push({ i, j, n: dir.toArray() });
      const back = dir.clone().negate();
      for (const l of a)
        for (const r of b) {
          const g = linear(l.k, dir);
          limits.push({
            name: "pieces " + i + "/" + j,
            slack: -project(l, dir) - project(r, back),
            gradient: linear(r.k, dir).map((v, k) => v - g[k]),
          });
        }
    }
  return { limits, normals };
}

export const inner = (a: number[], b: number[]) =>
  a.reduce((v, x, i) => v + x * b[i], 0);
export function clearance(limits: Limit[], change: number[]) {
  let margin = Infinity,
    name = "";
  for (const row of limits) {
    const value = row.slack + inner(row.gradient, change);
    if (value < margin) {
      margin = value;
      name = row.name;
    }
  }
  return { margin, name };
}
