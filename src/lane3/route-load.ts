import type { PortNetwork } from "./port-network-checker";
import { toCheckerNetwork, type SavedRoute } from "./saved-route";
import type { Lane3Site } from "./site";

export interface LoadedLane3Route {
  title: string;
  source: string;
  saved: SavedRoute;
  /** Checker-ready network when conversion succeeds; otherwise the authored graph. */
  network: PortNetwork;
  checkerNetwork: PortNetwork | null;
  conversionError: string | null;
  siteOverride?: Lane3Site;
  coordinateNotes: string[];
}

export const LANE3_VIEWER_PRESETS = [
  {
    id: "shared-drain",
    label: "Shared drain (phase 6)",
    file: "findings/phase6/shared-drain-route.json",
  },
  {
    id: "hand-built",
    label: "Hand-built candidate 1835",
    file: "findings/phase6/hand-built-route.json",
  },
  {
    id: "as-built",
    label: "Estimated as-built",
    file: "findings/phase6/as-built-estimated-route.json",
  },
] as const;

export type Lane3ViewerPresetId = (typeof LANE3_VIEWER_PRESETS)[number]["id"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function finitePoint(value: unknown): value is { x: number; y: number; z: number } {
  return isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z);
}

function looksLikeNetwork(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.ports) && Array.isArray(value.pipes) && Array.isArray(value.fittings);
}

/** Reject files that cannot be drawn. Checker-rejected but drawable networks still pass. */
export function assertDrawableNetwork(value: unknown): SavedRoute {
  if (!isRecord(value)) throw new Error("That file is not a Lane 3 route object.");
  if (!Array.isArray(value.ports) || !Array.isArray(value.pipes) || !Array.isArray(value.fittings)) {
    throw new Error("That file is not a SavedRoute or PortNetwork.");
  }
  const portIds = new Set<string>();
  value.ports.forEach((port, index) => {
    if (!isRecord(port) || typeof port.id !== "string" || !port.id) {
      throw new Error(`Port ${index} is missing a drawable id and finite 3D point.`);
    }
    if (!finitePoint(port.point)) {
      throw new Error(`Port ${port.id} needs a finite 3D point.`);
    }
    portIds.add(port.id);
  });
  value.pipes.forEach((pipe, index) => {
    if (!isRecord(pipe) || typeof pipe.id !== "string" || !pipe.id) {
      throw new Error(`Pipe ${index} is not a drawable pipe object.`);
    }
    if (typeof pipe.fromPortId !== "string" || typeof pipe.toPortId !== "string" || !pipe.fromPortId || !pipe.toPortId) {
      throw new Error(`Pipe ${pipe.id} is missing endpoints.`);
    }
    if (portIds.size && (!portIds.has(pipe.fromPortId) || !portIds.has(pipe.toPortId))) {
      throw new Error(`Pipe ${pipe.id} refers to a missing port.`);
    }
    if (!Number.isFinite(pipe.sizeIn as number)) {
      throw new Error(`Pipe ${pipe.id} needs a finite size.`);
    }
  });
  value.fittings.forEach((fitting, index) => {
    if (!isRecord(fitting) || typeof fitting.id !== "string" || !fitting.id || !Array.isArray(fitting.ports)) {
      throw new Error(`Fitting ${index} is not a drawable fitting object.`);
    }
    fitting.ports.forEach((port, portIndex) => {
      if (!isRecord(port) || typeof port.portId !== "string" || !port.portId) {
        throw new Error(`Fitting ${fitting.id} port ${portIndex} is invalid.`);
      }
    });
  });
  const connections = value.connections === undefined ? [] : value.connections;
  if (!Array.isArray(connections)) throw new Error("Connections must be an array.");
  connections.forEach((connection, index) => {
    if (!isRecord(connection) || typeof connection.aPortId !== "string" || typeof connection.bPortId !== "string") {
      throw new Error(`Connection ${index} is invalid.`);
    }
  });
  const fixtures = value.fixtures === undefined ? [] : value.fixtures;
  if (!Array.isArray(fixtures)) throw new Error("Fixtures must be an array.");
  const terminals = isRecord(value.terminals)
    ? value.terminals
    : { drainPortId: "", airPortId: "" };
  return {
    ...(value as unknown as SavedRoute),
    connections: connections as SavedRoute["connections"],
    fixtures: fixtures as SavedRoute["fixtures"],
    terminals: terminals as SavedRoute["terminals"],
  };
}

function looksLikeSite(value: unknown): value is Lane3Site {
  if (!isRecord(value)) return false;
  return Array.isArray(value.members) && Array.isArray(value.openings);
}

/** Accept a SavedRoute, a raw PortNetwork, or a findings sidecar wrapper. */
export function parseLane3RouteJson(raw: unknown, source = "imported JSON"): LoadedLane3Route {
  if (!isRecord(raw)) throw new Error("That file is not a Lane 3 route object.");
  const wrapped = looksLikeNetwork(raw.network);
  const candidate = wrapped ? raw.network : looksLikeNetwork(raw) ? raw : null;
  if (!candidate) throw new Error("That file is not a SavedRoute or PortNetwork.");
  const saved = assertDrawableNetwork(candidate);
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title : source;
  const coordinateNotes = Array.isArray(raw.coordinateNotes)
    ? raw.coordinateNotes.filter((note): note is string => typeof note === "string")
    : [];
  const siteOverride = wrapped && looksLikeSite(raw.siteOverride) ? raw.siteOverride : undefined;
  let checkerNetwork: PortNetwork | null = null;
  let conversionError: string | null = null;
  try {
    checkerNetwork = toCheckerNetwork(saved);
  } catch (error) {
    conversionError = error instanceof Error ? error.message : "Could not convert that saved route for the checker.";
  }
  return {
    title,
    source,
    saved,
    network: checkerNetwork ?? saved,
    checkerNetwork,
    conversionError,
    siteOverride,
    coordinateNotes,
  };
}

export function parseLane3RouteText(raw: string, source = "imported JSON"): LoadedLane3Route {
  if (!raw.trim()) throw new Error("That file is empty.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  return parseLane3RouteJson(parsed, source);
}

export async function readImportedLane3Route(file: Blob, source = file instanceof File ? file.name : "imported JSON"): Promise<LoadedLane3Route> {
  return parseLane3RouteText(await file.text(), source);
}
