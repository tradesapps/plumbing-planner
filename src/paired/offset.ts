import { Vector3 as V } from "three";
import { at, segment, type Pose } from "../wall/model";

// Keep both parallel legs along the original sweep/wye axis v. Intersect
// the cone of 45 degree directions with the specified grade, then choose
// the across-wall root. No bending at the socket or changed site input.
// Charlotte DC-DWV p.32 2 inch PVC 321, center to stop = 1.5 each side.
export const connectorCuts = [1.75, 2, 2.5] as const;
export const offsetGrade = 0.375;
const take = 1.5;
export function offsetPose(p: Pose, cut: number, grade = offsetGrade): Pose {
  if (!(
    Number.isFinite(cut) &&
    cut >= 1.5 &&
    cut <= (p.pipe.branch.axis.z > 0 ? 3.5 : 8) &&
    Number.isFinite(grade) &&
    grade >= 0.25 &&
    grade <= 0.5
  ))
    throw Error("Outside supported offset trial");
  const { branch, drop, lead, tail } = p.pipe;
  const D = drop.a,
    k = drop.axis,
    v = branch.axis,
    m = lead.axis;
  const h = Math.sin(Math.atan(grade / 12)),
    horizontal = 1 - v.y * v.y;
  const t = (Math.SQRT1_2 + h * v.y) / horizontal;
  const a = Math.sqrt((1 - h * h) / horizontal - t * t);
  const w = new V(t * v.x - a * v.z, -h, t * v.z + a * v.x);
  if (!(v.z > 0 ? w.z > 0 : w.x > 0)) throw Error("Invalid connector bearing.");
  const middleLength = cut + 2 * take;
  const outerLength = (lead.a.z - D.z - middleLength * w.z) / v.z;
  const n = new V(-m.y, m.x, 0);
  const displacement = v
    .clone()
    .multiplyScalar(outerLength)
    .addScaledVector(w, middleLength);
  const S = at(D, k, lead.a.clone().sub(D).sub(displacement).dot(n) / k.dot(n));
  const J = S.clone().add(displacement);
  // Equalize the straight gaps after the hub depths on the two outer legs.
  const firstLength = (outerLength + 3.25 - 4.625) / 2;
  const E = at(S, v, firstLength),
    F = at(E, w, middleLength);
  const before = segment("branch", 2, S, E, v, 3.25, take);
  const middle = segment("branch", 2, E, F, w, take, take);
  const pipe = {
    ...p.pipe,
    drop: segment("drop", 2, p.centers.H, S, k, 2.3125, 3.25),
    branch: segment("branch", 2, F, J, v, take, 4.625),
    lead: segment("lead", 3, lead.a, J, m, 0, 4.125),
    tail: segment("tail", 3, J, tail.z, m, 0.875, 0),
  };
  const parts = p.parts.flatMap((q) =>
    q.id === "branch" ? [before, middle, pipe.branch] : [pipe[q.id]],
  );
  return {
    ...p,
    centers: { ...p.centers, S, J },
    pipe,
    parts,
    offset: { before, middle, original: p.centers.J },
  };
}
