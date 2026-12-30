import { Vector3 as V } from "three";
import type { Pin, Side } from "./assembly";
import { minGrade } from "../study/site";

// Infer wall grade candidates from the held pipe only. No fitting
// generator, remembered placement, or survey grade enters this inverse.
const main = new V(48, -1, 0).normalize();
function roots(q: Pin, side: Side) {
  const w = new V().subVectors(q.z, q.a).normalize();
  const id = q.id.split(".")[1];
  switch (id) {
    case "arm":
    case "wall":
    case "before":
    case "branch":
      return [(-12 * w.y) / w.x];
    case "stub":
    case "vent":
    case "drop":
      return [(12 * w.x) / w.y];
    case "middle": {
      // The two flanking pipes have the same axis v. The wye and
      // elbow impose v·m = v·w = cos(45°). The minimum-norm point on
      // these planes lies along their bisector; add a normal to reach
      // the unit sphere. Try both roots with the correct wall sign.
      const normal = new V().crossVectors(main, w);
      if (normal.lengthSq() < 1e-16) return [];
      const center = w
        .clone()
        .add(main)
        .multiplyScalar(Math.SQRT1_2 / (1 + main.dot(w)));
      const h = 1 - center.lengthSq();
      if (h < -1e-12) return [];
      normal.setLength(Math.sqrt(Math.max(0, h)));
      return [center.clone().sub(normal), center.add(normal)]
        .filter((v) => v.x > 0 && (side === "A" ? v.z > 0 : v.z < 0))
        .map((v) => (-12 * v.y) / v.x);
    }
    default:
      return [];
  }
}

export function fromHeld(side: Side, pins: Pin[]) {
  const values: number[] = [];
  // Directly pitched pipes are generally better conditioned than a
  // short connector or a nearly square stub. Never round to tape marks.
  const informative = pins
    .filter((q) => q.id.startsWith(side + "."))
    .sort((a, b) => {
      const rank = (p: Pin) =>
        p.id.endsWith(".middle") ? 2 : p.id.endsWith(".stub") ? 1 : 0;
      return rank(a) - rank(b);
    });
  for (const q of informative)
    for (const grade of roots(q, side)) {
      if (!(grade >= minGrade - 1e-10 && grade <= 0.5 + 1e-10)) continue;
      const g = Math.max(minGrade, Math.min(0.5, grade));
      if (!values.some((v) => Math.abs(v - g) < 1e-11)) values.push(g);
    }
  return values;
}
