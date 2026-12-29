import tables from "./bim.json";
import { Vector3 as V } from "three";
import { witness, replay } from "./replay";
import type { Layout } from "./layout";

// Sensitivity only. Hold the ports, axes and virtual intersections fixed.
// Leave the 401 reducing tee untouched. Its exact table is unavailable.
// The hypothetical new lengths never get written to the official cut list.
export function compare(l: Layout) {
  const data = witness(l);
  const original = replay(l.job, data, false, "table");
  const copy = structuredClone(data);
  const trap = tables["706X"].row,
    wye = tables["601"].row,
    elbow = tables["321"].row;
  const move = (p: V, v: V, d: number) => p.clone().addScaledVector(v, d);
  const rows = copy.pipes.map((part, i) => {
    const p = l.pipes[i];
    const start = (d: number) => {
      part.start = move(p.from, p.axis, d).toArray();
    };
    const end = (d: number) => {
      part.end = move(p.to, p.axis, -d).toArray();
    };
    switch (p.id) {
      case "drop":
        part.end = move(l.f.trap, p.axis, trap.B - trap.C).toArray();
        break;
      case "arm":
        start(trap.A);
        break;
      case "branch":
        end(wye.C);
        break;
      case "before":
        end(wye.A - wye.B);
        break;
      case "after":
        start(wye.B);
        break;
      case "vent":
        if (l.f.bends.length) end(elbow.A);
        break;
      case "lower":
      case "link":
      case "upper":
        start(elbow.A);
        end(elbow.A);
        break;
      case "stack":
        start(elbow.A);
        break;
    }
    const direction = new V(...part.end).sub(new V(...part.start));
    part.length = direction.dot(p.axis);
    return {
      id: p.id,
      catalog: p.cut,
      hypothetical: part.length,
      delta: part.length - p.cut,
    };
  });
  // Recheck using the same separation planes, independently of the recut.
  const recut = replay(l.job, copy, false, "table");
  return { original, recut, rows };
}
