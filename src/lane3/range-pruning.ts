import type { CenterlineNetwork, PointDomain } from "./centerline-candidate";
import type { Point3 } from "./independent-checker";
import type { RangeBox } from "./bounded-search";
import type { Interval } from "./ranges";

export interface FramingSolid {
  id: string;
  min: Point3;
  max: Point3;
}

export interface CollisionPruneInput {
  networks: CenterlineNetwork[];
  nodeDomains: Record<string, PointDomain>;
  box: RangeBox;
  framingSolids: FramingSolid[];
  outsideDiameterIn: Record<string, number>;
  /** Segment/solid pairs that may use a declared opening; do not prune those pairs. */
  possibleOpeningPairs?: Set<string>;
}

function midpointAndRadius(domain: number | Interval | Interval[], key: string, box: RangeBox): { mid: number; radius: number } | undefined {
  if (typeof domain === "number") return Number.isFinite(domain) ? { mid: domain, radius: 0 } : undefined;
  const cell = box[key];
  if (!cell) return undefined;
  const ranges = Array.isArray(domain) ? domain : [domain];
  if (!ranges.some((range) => range.min <= cell.min + 1e-9 && range.max + 1e-9 >= cell.max)) return undefined;
  const mid = (cell.min + cell.max) / 2;
  return { mid, radius: Math.max(Math.abs(mid - cell.min), Math.abs(cell.max - mid)) };
}

function pointFor(nodeId: string, domains: Record<string, PointDomain>, box: RangeBox): { point: Point3; radius: number } | undefined {
  const domain = domains[nodeId];
  if (!domain) return undefined;
  const x = midpointAndRadius(domain.x, `${nodeId}.x`, box);
  const y = midpointAndRadius(domain.y, `${nodeId}.y`, box);
  const z = midpointAndRadius(domain.z, `${nodeId}.z`, box);
  if (!x || !y || !z) return undefined;
  return { point: { x: x.mid, y: y.mid, z: z.mid }, radius: Math.hypot(x.radius, y.radius, z.radius) };
}

function distancePointToSolid(point: Point3, solid: FramingSolid): number {
  const dx = Math.max(solid.min.x - point.x, 0, point.x - solid.max.x);
  const dy = Math.max(solid.min.y - point.y, 0, point.y - solid.max.y);
  const dz = Math.max(solid.min.z - point.z, 0, point.z - solid.max.z);
  return Math.hypot(dx, dy, dz);
}

/**
 * Return a proof only when a fixed point on a centerline stays inside the pipe
 * radius of a framing solid for every coordinate in this range box. This is a
 * conservative whole-cell prune; failure to prove collision says nothing.
 */
export function proveCenterlineCollisionForWholeBox(input: CollisionPruneInput): string | undefined {
  for (const network of input.networks) {
    const outsideDiameter = input.outsideDiameterIn[String(network.size)];
    if (!Number.isFinite(outsideDiameter) || outsideDiameter <= 0) continue;
    const pipeRadius = outsideDiameter / 2;
    for (let index = 0; index < network.topology.edges.length; index++) {
      const [fromId, toId] = network.topology.edges[index];
      const from = pointFor(fromId, input.nodeDomains, input.box);
      const to = pointFor(toId, input.nodeDomains, input.box);
      if (!from || !to) continue;
      const segmentId = `${network.service}-${network.topology.id}-${index + 1}`;
      const maximumMotion = Math.max(from.radius, to.radius);
      for (const solid of input.framingSolids) {
        if (input.possibleOpeningPairs?.has(`${segmentId}/${solid.id}`)) continue;
        for (const t of [0.25, 0.5, 0.75]) {
          const point = {
            x: from.point.x + (to.point.x - from.point.x) * t,
            y: from.point.y + (to.point.y - from.point.y) * t,
            z: from.point.z + (to.point.z - from.point.z) * t,
          };
          const clearanceBound = distancePointToSolid(point, solid) + maximumMotion;
          if (clearanceBound < pipeRadius - 1e-8) {
            return `Every route in this range cell has ${segmentId} colliding with framing solid ${solid.id}`;
          }
        }
      }
    }
  }
  return undefined;
}
