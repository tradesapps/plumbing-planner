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

function looksLikeNetwork(value: unknown): value is SavedRoute {
  if (!isRecord(value)) return false;
  return Array.isArray(value.ports) && Array.isArray(value.pipes) && Array.isArray(value.fittings);
}

function looksLikeSite(value: unknown): value is Lane3Site {
  if (!isRecord(value)) return false;
  return Array.isArray(value.members) && Array.isArray(value.openings);
}

/** Accept a SavedRoute, a raw PortNetwork, or a findings sidecar wrapper. */
export function parseLane3RouteJson(raw: unknown, source = "imported JSON"): LoadedLane3Route {
  if (!isRecord(raw)) throw new Error("That file is not a Lane 3 route object.");
  const wrapped = looksLikeNetwork(raw.network);
  const saved = wrapped ? (raw.network as SavedRoute) : looksLikeNetwork(raw) ? (raw as SavedRoute) : null;
  if (!saved) throw new Error("That file is not a SavedRoute or PortNetwork.");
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
