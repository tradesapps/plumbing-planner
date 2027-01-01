import { family, sizeRow } from "./data/fittings";
import { dist, len, norm, sub, angleDeg } from "./geom";
import type { Material, RunSpec, Vec3 } from "./types";

// Direction vectors point along traversal at both ends. Numerical roundoff
// only. A socket is not allowed to swivel to rescue a near miss.
function aligned(direction: Vec3, axis: Vec3) {
  return len(axis) > 0 && dist(norm(direction), norm(axis)) < 1e-9;
}

// Charlotte DC-DWV p.10, socket depth C (not coupling length / 2).
export const hubDepth: Record<number, number> = {
  1.25: 0.687,
  1.5: 0.687,
  2: 0.75,
  3: 1.5,
  4: 1.75,
};

export function checkRouteFit(
  spec: RunSpec,
  material: Material,
  target: Vec3,
  bends: { catalogId: string; at: Vec3 }[],
) {
  const s = spec.search!;
  const p = spec.points;
  const end = p[p.length - 1];
  const fixedY = s.target || spec.service === "drain";
  if (
    p.length < 2 ||
    !(dist(s.from, p[0]) <= 1e-8) ||
    !(dist(end, fixedY ? target : { ...target, y: end.y }) <= 1e-8)
  )
    return "Misses a pipe end";
  const legs = p.slice(1).map((a, i) => sub(a, p[i]));
  if (legs.some((a) => !(len(a) >= 0.2 && Number.isFinite(len(a)))))
    return "Section below the 0.2″ modeling limit";
  if (s.fromAxis && !aligned(legs[0], s.fromAxis))
    return "Wrong inlet direction";
  if (s.targetAxis && !aligned(legs[legs.length - 1], s.targetAxis))
    return "Wrong outlet direction";
  const locked = s.fromAxis || s.targetAxis;
  const reach = legs.map(() => 0);
  for (let i = 1; i < legs.length; i++) {
    const angle = angleDeg(legs[i - 1], legs[i]);
    if (angle > 90 + 1e-7) return "Turn exceeds a single quarter bend";
    if (!locked || aligned(legs[i], legs[i - 1])) continue;
    const bend = bends.find((b) => b.at === p[i]);
    const nominal = bend && family(bend.catalogId).bendDeg;
    const part = bend && sizeRow(bend.catalogId, String(spec.size), material);
    if (!nominal || !part?.centerToEnd || Math.abs(angle - nominal) > 1e-6)
      return "No matching rigid bend";
    // Trial envelope uses the printed setback to the pipe stop plus C.
    const face = part.centerToEnd + hubDepth[spec.size];
    reach[i - 1] += face;
    reach[i] += face;
  }
  const short = legs.findIndex((v, i) => len(v) + 1e-9 < reach[i]);
  if (short >= 0)
    return `Section ${short + 1} needs ${(reach[short] - len(legs[short])).toFixed(3)}″ more hub space`;
  return undefined;
}
