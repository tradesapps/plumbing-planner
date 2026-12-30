import { Vector3 as V } from "three";
import { type Scheme, type Path, type Bend } from "./mixed";

const deg = Math.PI / 180;
const up = new V(0, 1, 0);
export type Build = { rolls: number[]; cuts: number[] };
export function instructions(path: Path): Build {
  const { axes } = path;
  const normals = axes
    .slice(1)
    .map((v, i) => axes[i].clone().cross(v).normalize());
  const rolls = normals.map((n, i) => {
    const previous = i ? normals[i - 1] : new V(-1, 0, 0);
    return (
      Math.atan2(axes[i].dot(previous.clone().cross(n)), previous.dot(n)) / deg
    );
  });
  return { rolls, cuts: [...path.cuts] };
}
// Replay independently from cuts and relative axial rotations.
// Rotation zero means keep bending the same way in the prior plane.
export function reconstruct(s: Scheme, b: Build) {
  if (
    b.cuts.length !== 4 ||
    b.rolls.length !== 3 ||
    ![...b.cuts, ...b.rolls].every(Number.isFinite)
  )
    throw Error("Expected four finite cuts and three rolls");
  const takeoff: Record<Bend, number> = {
    45: 1.5,
    60: s.source === "family" ? 1.31 : 1.25,
    22.5: s.source === "print" ? 0.5 : 0.69,
  };
  const axes = [up.clone().negate()];
  const starts: V[] = [],
    ends: V[] = [],
    centers: V[] = [];
  let start = new V(s.x, s.startY, 0);
  const n = new V(-1, 0, 0);
  for (let i = 0; i < 4; i++) {
    const u = axes[i];
    starts.push(start);
    const end = start.clone().addScaledVector(u, b.cuts[i]);
    ends.push(end);
    if (i === 3) break;
    const leg = takeoff[s.turns[i]];
    const o = end.clone().addScaledVector(u, leg);
    centers.push(o);
    n.applyAxisAngle(u, b.rolls[i] * deg);
    const w = u.clone().applyAxisAngle(n, s.turns[i] * deg);
    axes.push(w);
    start = o.clone().addScaledVector(w, leg);
  }
  const target = new V(s.end.x, s.end.y, s.end.z);
  const exit = new V(0, -s.end.grade, 12).normalize();
  const error = target.distanceTo(ends[3]),
    direction = exit.distanceTo(axes[3]);
  const grade = axes.every((u) => -u.y * 48 + 1e-9 >= Math.hypot(u.x, u.z));
  const exposures = b.cuts.map((v, i) => v - (i < 3 ? 1.5 : 0.75));
  // Joists at 28 and 44, 1.5 thick. Screen projection of both ends of
  // each socket cylinder and a spherical corner. No inferred joint slop.
  const gaps: number[] = [];
  const hull = (o: V, x: number, y: number) =>
    gaps.push(o.x - x - 28.75, 43.25 - o.x - x, o.y + 12 - y, -0.75 - o.y - y);
  for (const [i, o] of centers.entries()) {
    hull(o, 1.5, 1.5);
    for (const [p, u, sgn] of [
      [ends[i], axes[i], 1],
      [starts[i + 1], axes[i + 1], -1],
    ] as const) {
      const face = p.clone().addScaledVector(u, -sgn * 0.75);
      hull(
        face,
        1.5 * Math.sqrt(Math.max(0, 1 - u.x * u.x)),
        1.5 * Math.sqrt(Math.max(0, 1 - u.y * u.y)),
      );
    }
  }
  hull(ends[3], 1.1875, 1.1875 * Math.hypot(exit.x, exit.z));
  const margin = Math.min(...exposures, ...gaps);
  const agrees = error < 1e-8 && direction < 1e-9 && grade && margin >= -1e-9;
  return {
    error,
    direction,
    grade,
    exposures,
    margin,
    agrees,
    axes,
    starts,
    ends,
    centers,
  };
}
