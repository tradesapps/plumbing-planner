import type { NetworkPipe, PortNetwork } from "./port-network-checker";
import type { PortNetworkSearchResult } from "./port-network-search";

type SavedPipe = NetworkPipe & { supplementalVent?: true };
type Feasible = Extract<PortNetworkSearchResult, { status: "feasible" }>;
type Selection = Pick<Feasible,
  "searchTier" | "yellowAlternative" | "stationSweepScope" | "stationSweepStatus" | "optimizationComplete">;
export type SavedRoute = Omit<PortNetwork, "pipes"> & { pipes: SavedPipe[]; selection?: Selection };

/** Keep the physical service and the secondary air path separate in saved routes. */
export function toSavedRoute(result: Feasible): SavedRoute {
  const { route, searchTier, yellowAlternative, stationSweepScope, stationSweepStatus, optimizationComplete } = result;
  return {
    selection: { searchTier, yellowAlternative, stationSweepScope, stationSweepStatus, optimizationComplete },
    ...route,
    pipes: route.pipes.map((pipe): SavedPipe => pipe.service === "wet-vent"
      ? { ...pipe, service: "drain", supplementalVent: true }
      : pipe),
  };
}

/** Restore the graph tag only for explicitly marked shared drains. Older
 * networks already carry it. Leave supplementalVentPipeIds alone: the
 * checker uses that separate list for drains attached to a dry takeoff. */
export function toCheckerNetwork(saved: SavedRoute): PortNetwork {
  const { selection: _selection, ...network } = saved;
  return {
    ...network,
    pipes: network.pipes.map((pipe): NetworkPipe => {
      if (pipe.supplementalVent === undefined) return pipe;
      const { supplementalVent, ...drain } = pipe;
      if (supplementalVent !== true || drain.service !== "drain" || !drain.drainFlow) {
        throw new Error(`Invalid supplemental wet vent on ${pipe.id}: expected a drain with directed flow`);
      }
      return { ...drain, service: "wet-vent" };
    }),
  };
}
