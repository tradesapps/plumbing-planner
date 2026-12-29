import { Vector3 as V } from "three";
import type { Session } from "./session";
import { fixedBy, build, RISE } from "./model";
import { dimensions, radialSection, remainingCircle } from "./envelope";

export type OutletGuide = {
  mode: "volume" | "band" | "circle" | "cone";
  curves: V[][];
  caption: string;
};
function arc(n: number, point: (t: number) => V) {
  return Array.from({ length: n + 1 }, (_, i) => point(i / n));
}
const inches = (v: number) => Number(v.toFixed(4)) + "″";

// The mesh is explanatory. Only an exact XYZ query can supply a placement.
export function outletGuide(s: Session): OutletGuide {
  const p = s.pose,
    curves: V[][] = [];
  if (p.trap === null || fixedBy(s.locks, "last"))
    throw Error("Use a trap and leave the last elbow loose.");
  if (fixedBy(s.locks, "first")) {
    const circle = remainingCircle(s);
    curves.push(arc(96, (t) => new V(...circle.point(t * 360))));
    return {
      mode: "circle",
      curves,
      caption: "Outlet circle · radius " + inches(circle.radius),
    };
  }
  const { top, radii } = radialSection(p, RISE);
  const height = top - RISE;
  const { K, square, high } = dimensions(p);
  if (fixedBy(s.locks, "trap")) {
    const m = build(p),
      B = m.first.distanceTo(m.point);
    const angle = (r: number) =>
      Math.acos(Math.min(1, (r * r - K * K - B * B) / (2 * K * B)));
    const a = angle(radii![0]),
      b = angle(radii![1]);
    // With the trap held the radius B is constant. Polar angle is
    // measured from its outlet axis. Longitude sweeps a full turn.
    const side = new V(-m.i.y, m.i.x, 0);
    const at = (u: number, t: number) =>
      m.first
        .clone()
        .addScaledVector(m.i, B * Math.cos(u))
        .addScaledVector(side, B * Math.sin(u) * Math.cos(2 * Math.PI * t))
        .add(new V(0, 0, B * Math.sin(u) * Math.sin(2 * Math.PI * t)));
    for (let j = 0; j <= 4; j++)
      curves.push(arc(96, (t) => at(a + ((b - a) * j) / 4, t)));
    for (let j = 0; j < 16; j++)
      curves.push(arc(12, (t) => at(a + (b - a) * t, j / 16)));
    return {
      mode: "band",
      curves,
      caption: "Spherical band · radius " + inches(B) + " from first center",
    };
  }
  const at = (z: number, side: number, t: number) => {
    const r = radialSection(p, z).radii![side];
    return new V(
      r * Math.cos(2 * Math.PI * t),
      r * Math.sin(2 * Math.PI * t),
      z,
    );
  };
  // Inside and outside surfaces join at top and bottom. Include the
  // two elevation rings where the outer boundary changes curvature.
  const shoulder = Math.sqrt(Math.max(0, square - high * high));
  const levels = [-height, -shoulder, 0, shoulder, height];
  for (const z of levels) {
    curves.push(arc(128, (t) => at(RISE + z, 0, t)));
    if (Math.abs(z) < height - 1e-9)
      curves.push(arc(128, (t) => at(RISE + z, 1, t)));
  }
  for (let j = 0; j < 16; j++) {
    const path = arc(64, (t) => at(RISE + height * (2 * t - 1), 0, j / 16));
    path.push(...arc(64, (t) => at(RISE + height * (1 - 2 * t), 1, j / 16)));
    curves.push(path);
  }
  return {
    mode: "volume",
    curves,
    caption: "Free reach · outer radius " + inches(radii![1]),
  };
}
