import { adaptJobToLane3 } from "./lane3/job-input-adapter";
import { checkPortNetwork, type PortNetwork, type PortNetworkCheck, type PortNetworkFinding } from "./lane3/port-network-checker";
import { searchPortNetworks, type PortNetworkSearchResult, type SearchBlocker } from "./lane3/port-network-search";
import type { Lane3Site } from "./lane3/site";
import type { JobInput } from "./job";
import asBuiltJson from "../findings/phase6/as-built-estimated-route.json";

/** Interactive preview budget. One box still materializes rejected candidates on the measured bathroom. */
export const LANE3_PREVIEW_MAX_BOXES = 1;
export const LANE3_MEDIUM_MAX_BOXES = 200;
export const LANE3_FULL_MAX_BOXES = 100000;

export interface SavedLane3NetworkFile {
  title?: string;
  source?: string;
  coordinateNotes?: string[];
  network: PortNetwork;
  siteOverride?: Lane3Site;
}

export interface RankedRejectedCandidate {
  network: PortNetwork;
  check: PortNetworkCheck;
  findingCount: number;
  context?: { tier: 0 | 1 | 2; stage: string; inputVariant?: string; candidateFamily?: string };
}

export type Lane3PreviewOutcome =
  | {
      kind: "missing_inputs";
      missingInputs: string[];
    }
  | {
      kind: "search";
      search: PortNetworkSearchResult;
      site: Lane3Site;
      notes: string[];
      displayed?: {
        network: PortNetwork;
        check: PortNetworkCheck;
        /** True only when search returned feasible and the independent re-check has no hard rejection. */
        accepted: boolean;
        source: "accepted-route" | "closest-rejected";
      };
      closestRejected?: RankedRejectedCandidate;
      maxBoxes: number;
    };

export interface Lane3SavedCheck {
  title: string;
  framing: "estimated-sidecar" | "current-job";
  network: PortNetwork;
  site: Lane3Site;
  check: PortNetworkCheck;
  coordinateNotes: string[];
}

export function estimatedAsBuiltFile(): SavedLane3NetworkFile {
  return asBuiltJson as unknown as SavedLane3NetworkFile;
}

export function findingCount(check: PortNetworkCheck): number {
  return check.violations.length + check.needsReview.length + check.unsupportedRules.length;
}

export function rankRejected(a: RankedRejectedCandidate, b: RankedRejectedCandidate): number {
  return a.check.violations.length - b.check.violations.length
    || a.check.needsReview.length - b.check.needsReview.length
    || a.check.unsupportedRules.length - b.check.unsupportedRules.length
    || a.check.warnings.length - b.check.warnings.length
    || a.findingCount - b.findingCount;
}

export function searchStatusLabel(status: PortNetworkSearchResult["status"] | "missing_inputs"): string {
  if (status === "feasible") return "Checker-accepted route found";
  if (status === "infeasible") return "Infeasible at the declared 1/4 inch resolution in this candidate model";
  if (status === "budget_exhausted") return "Unresolved: search hit its box budget";
  if (status === "unresolved") return "Unresolved: some candidate ranges were not finished";
  if (status === "unsupported") return "Unsupported: hard checks passed, but an unsupported rule blocked acceptance";
  return "Missing inputs";
}

export function searchStatusExplanation(status: PortNetworkSearchResult["status"] | "missing_inputs"): string {
  if (status === "feasible") {
    return "The independent checker accepted this route under its current rules. That is not a full code review.";
  }
  if (status === "infeasible") {
    return "Every remaining candidate in this model failed. This does not prove the physical bathroom has no route.";
  }
  if (status === "budget_exhausted") {
    return "A capped search is unresolved, not infeasible. A rejected candidate is shown only as the closest examined route, not as an accepted layout.";
  }
  if (status === "unresolved") {
    return "The search did not finish the declared domain. This is not an infeasibility proof.";
  }
  if (status === "unsupported") {
    return "The checker could not decide an applicable rule. The route is not accepted.";
  }
  return "Lane 3 could not adapt this job. Fill the missing fields and run again.";
}

export function displayedRouteAccepted(searchStatus: PortNetworkSearchResult["status"], check: PortNetworkCheck): boolean {
  return searchStatus === "feasible"
    && check.violations.length === 0
    && check.unsupportedRules.length === 0
    && check.status !== "rejected";
}

export function runLane3Preview(job: JobInput, options: { maxBoxes?: number } = {}): Lane3PreviewOutcome {
  const maxBoxes = options.maxBoxes ?? LANE3_PREVIEW_MAX_BOXES;
  const adapted = adaptJobToLane3(job, { maxTopologies: 10000, maxBoxes, coarseStepIn: 12 });
  if (adapted.status !== "ready") return { kind: "missing_inputs", missingInputs: adapted.missingInputs };

  let closestRejected: RankedRejectedCandidate | undefined;
  const search = searchPortNetworks({
    ...adapted.input,
    maxBoxes,
    onRejectedCandidate(network, check, context) {
      const ranked: RankedRejectedCandidate = {
        network: structuredClone(network),
        check: structuredClone(check),
        findingCount: findingCount(check),
        context,
      };
      if (!closestRejected || rankRejected(ranked, closestRejected) < 0) closestRejected = ranked;
    },
  });

  const acceptedNetwork = search.status === "feasible" ? search.route : undefined;
  const displayedNetwork = acceptedNetwork ?? closestRejected?.network;
  const displayedCheck = displayedNetwork ? checkPortNetwork(displayedNetwork, adapted.site) : undefined;
  const accepted = !!(acceptedNetwork && displayedCheck && displayedRouteAccepted(search.status, displayedCheck));

  return {
    kind: "search",
    search,
    site: adapted.site,
    notes: adapted.notes,
    maxBoxes,
    closestRejected,
    displayed: displayedNetwork && displayedCheck
      ? {
          network: displayedNetwork,
          check: displayedCheck,
          accepted,
          source: accepted ? "accepted-route" : "closest-rejected",
        }
      : undefined,
  };
}

export function checkSavedLane3Network(
  job: JobInput,
  file: SavedLane3NetworkFile,
  framing: "estimated-sidecar" | "current-job" = "estimated-sidecar",
): Lane3SavedCheck | { kind: "missing_inputs"; missingInputs: string[] } {
  const adapted = adaptJobToLane3(job, { maxTopologies: 1, maxBoxes: 1, coarseStepIn: 12 });
  if (adapted.status !== "ready") return { kind: "missing_inputs", missingInputs: adapted.missingInputs };
  const useSidecar = framing === "estimated-sidecar" && !!file.siteOverride;
  const site = useSidecar ? file.siteOverride! : adapted.site;
  return {
    title: file.title ?? "Saved Lane 3 network",
    framing: useSidecar ? "estimated-sidecar" : "current-job",
    network: file.network,
    site,
    check: checkPortNetwork(file.network, site),
    coordinateNotes: file.coordinateNotes ?? [],
  };
}

export function findingsForDisplay(check: PortNetworkCheck): Array<PortNetworkFinding & { group: "violation" | "warning" | "needsReview" | "unsupported" }> {
  return [
    ...check.violations.map((finding) => ({ ...finding, group: "violation" as const })),
    ...check.warnings.map((finding) => ({ ...finding, group: "warning" as const })),
    ...check.needsReview.map((finding) => ({ ...finding, group: "needsReview" as const })),
    ...check.unsupportedRules.map((rule) => ({
      rule,
      severity: "needs_review" as const,
      message: rule,
      group: "unsupported" as const,
    })),
  ];
}

export function blockerLines(blockers: SearchBlocker[] | undefined): string[] {
  return (blockers ?? []).slice(0, 12).map((blocker) => {
    const where = blocker.memberId ? ` at ${blocker.memberId}` : "";
    const fixtures = blocker.fixtureIds.length ? ` (${blocker.fixtureIds.join(", ")})` : "";
    return `${blocker.findingKind}${where}${fixtures}: ${blocker.count}`;
  });
}
