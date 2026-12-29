import { Vector3 as V } from "three";

const c = Math.SQRT1_2;
const up = new V(0, 1, 0);
export const elbowStop = 1.125;
export const elbowFace = elbowStop + 0.687;

export interface StackHold {
  start: [number, number, number];
  end: [number, number, number];
}

export interface ReturnPlan {
  side: number;
  root: number;
  firstCut: number;
  secondCut: number;
  bends: V[];
  link: number;
  tail: number;
}

// From an inclined riser through a fixed point, place four 321 elbows.
// The first pair restores the riser direction. The second pair turns it
// to vertical. The last leg ends PLUMB on the exact stack terminal.
export function returnPlans(
  first: V,
  q: V,
  stack: V,
  firstCut: number,
  secondCut: number,
  held?: StackHold,
) {
  const out: ReturnPlan[] = [];
  const L1 = firstCut + 2 * elbowStop,
    L2 = secondCut + 2 * elbowStop;
  if (!(L1 >= 2 * elbowFace && L2 >= 2 * elbowFace)) return out;
  const fixed = held
    ? new V(...held.start).addScaledVector(up, -elbowStop)
    : undefined;
  if (
    held &&
    (!stack.equals(new V(...held.end)) ||
      held.start[0] !== stack.x ||
      held.start[2] !== stack.z ||
      !Number.isFinite(held.start[1]))
  )
    return out;
  const W = up.clone().addScaledVector(q, -q.y);
  if (W.lengthSq() < 1e-14 || q.y <= 0) return out; // parallel axes require another family
  const bisector = up.clone().add(q).normalize();
  const h = q.clone().cross(up).normalize();
  const a = c / bisector.dot(q);
  if (a > 1) return out;
  for (const side of [-1, 1]) {
    // dot(v2,up) = dot(v2,q) = cos(45°)
    const v2 = bisector
      .clone()
      .multiplyScalar(a)
      .addScaledVector(h, side * Math.sqrt(1 - a * a));
    const R = stack.clone().sub(first).addScaledVector(v2, -L2);
    // In the plane normal to q the unknown vertical tail T must satisfy
    // |P-T W| = L1 sin(45°). Intersect the line and circle geometrically.
    const P = R.clone().addScaledVector(q, -R.dot(q));
    const mid = P.dot(W) / W.lengthSq();
    const span2 = (L1 * c) ** 2 - P.clone().addScaledVector(W, -mid).lengthSq();
    if (span2 < 0 && !fixed) continue;
    // Once the stack pipe is held, substitute its exact fourth center.
    // Only discrete cuts satisfying the circle equation can remain.
    if (
      fixed &&
      Math.abs(
        P.clone()
          .addScaledVector(W, fixed.y - stack.y)
          .length() -
          L1 * c,
      ) > 1e-10
    )
      continue;
    for (const root of fixed
      ? [Math.sign(stack.y - fixed.y - mid)]
      : span2 === 0
        ? [0]
        : [-1, 1]) {
      const tail = fixed
        ? stack.y - fixed.y
        : mid + root * Math.sqrt(span2 / W.lengthSq());
      const link = R.dot(q) - tail * q.y - L1 * c;
      if (link < 2 * elbowFace || tail < elbowFace) continue;
      const second = first
        .clone()
        .addScaledVector(q, L1 * c)
        .add(P)
        .addScaledVector(W, -tail);
      const third = second.clone().addScaledVector(q, link);
      const fourth = fixed?.clone() ?? stack.clone().addScaledVector(up, -tail);
      if (second.y <= first.y || fourth.y <= third.y) continue;
      out.push({
        side,
        root,
        firstCut,
        secondCut,
        bends: [first, second, third, fourth],
        link,
        tail,
      });
    }
  }
  return out;
}
