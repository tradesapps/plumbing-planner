import { Vector3 as V } from "three";
import { fitEnds } from "../reach/ends";
import { fresh } from "../reach/session";
import { build } from "../reach/model";
import { type Fall, type Terminal } from "./model";

// Place the old dry-fitting tool with its free origin at the tee face.
// The old vertical coordinate is Z. Map horizontal X along the bay (Z)
// and horizontal Y across the wall (X), preserving handedness.
export function crosscheck(end: Terminal, row: Fall) {
  const o = row.drop.a.clone();
  o.y -= 0.75;
  const q = fitEnds(
    fresh(),
    {
      point: new V(end.z, end.x - o.x, end.y - o.y),
      axis: new V(12, 0, -end.grade),
    },
    45,
  );
  if ("reason" in q) return { reason: q.reason };
  const trial = build(q.pose);
  const world = (p: V) => o.clone().add(new V(p.y, p.z, p.x));
  const errors = [
    Math.abs(q.leadCut! + 0.75 - row.drop.length),
    Math.abs(q.connectorCut - row.link.length),
    Math.abs(q.tailCut - row.outlet.length),
    world(trial.first).distanceTo(row.first),
    world(trial.last).distanceTo(row.last),
    world(trial.point).distanceTo(new V(end.x, end.y, end.z)),
  ];
  return { pose: q.pose, error: Math.max(...errors) };
}

// Recover both sweeps with rotation matrices, using the three cuts
// and two independent roll settings only. Ignore the solved centers.
export function fromCuts(
  start: V,
  roll: number,
  turn: number,
  drop: number,
  link: number,
  outlet: number,
) {
  const down = new V(0, -1, 0);
  const horizontal = new V(0, 0, 1).applyAxisAngle(down, -roll);
  const normal = down.clone().cross(horizontal).normalize();
  const mid = down.clone().applyAxisAngle(normal, Math.PI / 4);
  const hinge = normal.clone().applyAxisAngle(mid, Math.PI + turn);
  const axis = mid.clone().applyAxisAngle(hinge, Math.PI / 4);
  const a = start.clone().addScaledVector(down, drop + 1.5);
  const b = a.clone().addScaledVector(mid, link + 3);
  const end = b.clone().addScaledVector(axis, outlet + 1.5);
  return { a, b, axis, end };
}
