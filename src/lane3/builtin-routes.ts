import asBuiltRoute from "../../findings/phase6/as-built-estimated-route.json";
import handBuiltRoute from "../../findings/phase6/hand-built-route.json";
import sharedDrainRoute from "../../findings/phase6/shared-drain-route.json";
import { LANE3_VIEWER_PRESETS, parseLane3RouteJson, type Lane3ViewerPresetId, type LoadedLane3Route } from "./route-load";

const PRESET_JSON: Record<Lane3ViewerPresetId, unknown> = {
  "shared-drain": sharedDrainRoute,
  "hand-built": handBuiltRoute,
  "as-built": asBuiltRoute,
};

export function loadBuiltinLane3Route(id: Lane3ViewerPresetId): LoadedLane3Route {
  const preset = LANE3_VIEWER_PRESETS.find((item) => item.id === id);
  if (!preset) throw new Error(`Unknown Lane 3 route preset ${id}.`);
  return parseLane3RouteJson(PRESET_JSON[id], preset.file);
}

export function isLane3ViewerPresetId(value: string | null): value is Lane3ViewerPresetId {
  return LANE3_VIEWER_PRESETS.some((preset) => preset.id === value);
}
