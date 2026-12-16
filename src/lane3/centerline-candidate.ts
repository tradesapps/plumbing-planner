import type { CandidateRoute, Point3, Service } from "./independent-checker";
import type { ConnectionTopology } from "./topologies";
import type { Interval } from "./ranges";
import type { RangeBox } from "./bounded-search";

export type CoordinateDomain = number | Interval | Interval[];
export interface PointDomain {
  x: CoordinateDomain;
  y: CoordinateDomain;
  z: CoordinateDomain;
}

export interface CenterlineNetwork {
  topology: ConnectionTopology;
  service: Service;
  size: string | number;
}

const EPS = 1e-9;

function resolveCoordinate(nodeId: string, axis: "x" | "y" | "z", domain: CoordinateDomain, box: RangeBox): number | undefined {
  if (typeof domain === "number") return Number.isFinite(domain) ? domain : undefined;
  const cell = box[`${nodeId}.${axis}`];
  if (!cell) return undefined;
  const allowed = Array.isArray(domain) ? domain : [domain];
  if (!allowed.some((range) => Number.isFinite(range.min) && Number.isFinite(range.max) && range.min <= range.max &&
      cell.min >= range.min - EPS && cell.max <= range.max + EPS)) return undefined;
  return (cell.min + cell.max) / 2;
}

function topologyNodeIds(topology: ConnectionTopology): string[] | undefined {
  const ids = [topology.sinkId, ...topology.sourceIds, ...topology.junctionIds];
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length || !topology.edges.length) return undefined;
  const allowed = new Set(ids);
  if (topology.edges.some(([from, to]) => !allowed.has(from) || !allowed.has(to) || from === to)) return undefined;
  return ids;
}

/**
 * Build straight centerline segments for explicit tree connections. This is a
 * search witness format, not a fitting-aware installation route: fitting
 * bodies, rotations, take-up, and legal connection geometry remain unverified.
 */
export function buildCenterlineTreeCandidate(
  networks: CenterlineNetwork[],
  nodeDomains: Record<string, PointDomain>,
  box: RangeBox,
): CandidateRoute | null {
  if (!networks.length) return null;
  const points = new Map<string, Point3>();
  const segments: CandidateRoute["segments"] = [];
  const segmentsByPhysicalEdge = new Map<string, CandidateRoute["segments"][number]>();

  for (const network of networks) {
    const nodeIds = topologyNodeIds(network.topology);
    if (!nodeIds || !Number.isFinite(Number(network.size)) || Number(network.size) <= 0) return null;
    for (const id of nodeIds) {
      const domain = nodeDomains[id];
      if (!domain) return null;
      const point = {
        x: resolveCoordinate(id, "x", domain.x, box),
        y: resolveCoordinate(id, "y", domain.y, box),
        z: resolveCoordinate(id, "z", domain.z, box),
      };
      if (point.x === undefined || point.y === undefined || point.z === undefined) return null;
      const previous = points.get(id);
      if (previous && (Math.abs(previous.x - point.x) > EPS || Math.abs(previous.y - point.y) > EPS || Math.abs(previous.z - point.z) > EPS)) {
        return null;
      }
      points.set(id, point as Point3);
    }
    for (let index = 0; index < network.topology.edges.length; index++) {
      const [from, to] = network.topology.edges[index];
      const physicalKey = JSON.stringify([from, to].sort((left, right) => left.localeCompare(right)));
      const existing = segmentsByPhysicalEdge.get(physicalKey);
      if (existing) {
        if (Number(existing.size) !== Number(network.size)) return null;
        if (!existing.services.includes(network.service)) existing.services.push(network.service);
        if (network.service === "drain") {
          if (existing.drainFlow && (existing.drainFlow[0] !== from || existing.drainFlow[1] !== to)) return null;
          existing.drainFlow = [from, to];
        }
      } else {
        const segment: CandidateRoute["segments"][number] = {
          id: `${network.service}-${network.topology.id}-${index + 1}`,
          from,
          to,
          size: network.size,
          services: [network.service],
        };
        if (network.service === "drain") segment.drainFlow = [from, to];
        segmentsByPhysicalEdge.set(physicalKey, segment);
        segments.push(segment);
      }
    }
  }

  return {
    nodes: [...points].map(([id, point]) => ({ id, point })),
    segments,
  };
}
