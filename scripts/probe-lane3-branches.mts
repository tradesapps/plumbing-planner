// npx vite-node scripts/probe-lane3-branches.mts                      (192 fixed-station networks)
// npx vite-node scripts/probe-lane3-branches.mts --default            (full measured search)
// Append --stop-after=5000 for a reproducible prefix. This interrupts the observer
// without changing search budgets and never reports a terminal search status.
// --default --save-route=path.json writes the selected network for check-lane3-network.mts.
import { toSavedRoute } from "../src/lane3/saved-route";
import { writeFileSync } from "node:fs";
import bathroom from "../tests/fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { auditFittingSpace } from "../src/lane3/fitting-space";
import { estimatePortNetworkCost, assignWallDrops, materializeHoleChainCandidate, searchPortNetworks } from "../src/lane3/port-network-search";
import { enumerateSharedSegmentTopologies } from "../src/lane3/shared-segment-topologies";
import type { RangeBox } from "../src/lane3/bounded-search";

const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
const { input, site } = adapted;
const started = performance.now();
const elapsed = () => Math.round((performance.now() - started) / 1000);
const summary = () => ({ built: 0, rejected: 0, unsupported: 0, screened: 0, needs_review: 0,
  min: Infinity, max: 0, totalViolations: 0, candidatesByRule: {} as Record<string, number> });

function tally(stats: ReturnType<typeof summary>, check: ReturnType<typeof checkPortNetwork>) {
  stats.built++;
  stats[check.status]++;
  stats.totalViolations += check.violations.length;
  stats.min = Math.min(stats.min, check.violations.length);
  stats.max = Math.max(stats.max, check.violations.length);
  for (const rule of new Set(check.violations.map((item) => item.rule))) {
    stats.candidatesByRule[rule] = (stats.candidatesByRule[rule] ?? 0) + 1;
  }
}

if (process.argv.includes("--default")) {
  const stats = summary();
  const wallChecks = { overlappingRuns: 0, duplicateSisters: 0, pairedBoreFailures: 0,
    washerUnsupported: 0, supportedMin: Infinity };
  const cutoff = Number(process.argv.find((arg) => arg.startsWith("--stop-after="))?.split("=")[1] ?? Infinity);
  if (!(cutoff > 0)) throw new Error("Use a positive diagnostic candidate count.");
  const stopped = new Error("Diagnostic stopped before search completion");
  const comparison = { fitCandidates: 0, minModifications: Infinity, minCost: Infinity, cheapestGapIn: 0 };
  let roomiest: { gapIn: number; cost: number; status: string; wyes: ReturnType<typeof auditFittingSpace>["wyes"] } | undefined;
  const nearContacts: { gapIn: number; cost: number; status: string; pipeId: string;
    wyes: ReturnType<typeof auditFittingSpace>["wyes"] }[] = [];
  let best: unknown;
  let bestSupported: unknown;
  let supportedMin = Infinity;
  try {
    const result = searchPortNetworks({ ...input, onCandidateEvaluated(network, check, context) {
      const supported = check.unsupportedRules.length === 0;
      if (supported && !check.violations.length && !check.needsReview.some(f => f.rule === "wet-vent air path")) {
        const audit = auditFittingSpace(network, site, input.material);
        const gapIn = Math.min(...audit.pieces.map(p => p.gapIn ?? -Infinity));
        const cost = estimatePortNetworkCost(network, input.costWeights);
        if (!audit.blockers.length && Number.isFinite(gapIn)) {
          comparison.fitCandidates++;
          comparison.minModifications = Math.min(comparison.minModifications, network.modifications?.length ?? 0);
          if (cost < comparison.minCost) {
            comparison.minCost = cost;
            comparison.cheapestGapIn = gapIn;
          }
        }
        const tight = audit.pieces.find(p => p.pipeId.startsWith("main.") && p.difficulty === "near contact");
        if (!audit.blockers.length && tight?.gapIn != null) {
          nearContacts.push({ gapIn: tight.gapIn, cost, status: check.status, pipeId: tight.pipeId,
            wyes: audit.wyes.filter(w => w.onMain) });
        }
        if (!audit.blockers.length && Number.isFinite(gapIn) && (!roomiest || gapIn > roomiest.gapIn + 1e-7 ||
            (Math.abs(gapIn - roomiest.gapIn) < 1e-7 && cost < roomiest.cost))) {
          roomiest = { gapIn, cost, status: check.status, wyes: audit.wyes };
        }
      }
      if (supported) wallChecks.supportedMin = Math.min(wallChecks.supportedMin, check.violations.length);
      if (check.unsupportedRules.some((rule) => rule.includes("clothes-washer"))) wallChecks.washerUnsupported++;
      if (check.violations.some((v) => v.rule === "pipe clearance" &&
        v.objectId?.split("/").every((id) => id.startsWith("wall-run.")))) wallChecks.overlappingRuns++;
      const sisters = network.modifications?.filter((m) => m.kind === "stud-sister")
        .map((m) => `${m.memberId}:${m.sisterSide}`) ?? [];
      if (sisters.length !== new Set(sisters).size) wallChecks.duplicateSisters++;
      if (check.violations.some((v) => v.rule === "stud sister paired bore")) wallChecks.pairedBoreFailures++;
      if (check.violations.length < stats.min || (supported && check.violations.length < supportedMin)) {
        const detail = { ...context, status: check.status, violations: check.violations.length,
          findings: check.violations.map((v) => [v.rule, v.objectId, v.measured]),
          review: check.needsReview.length, unsupported: check.unsupportedRules,
          modifications: network.modifications?.map((m) => m.id),
          yellowLabels: network.modifications?.flatMap((m) => m.yellowLabel ? [m.yellowLabel] : []) ?? [],
          yellowVents: network.yellowVentPipeIds ?? [] };
        if (check.violations.length < stats.min) best = detail;
        if (supported && check.violations.length < supportedMin) {
          supportedMin = check.violations.length;
          bestSupported = detail;
        }
      }
      tally(stats, check);
      if (stats.built % 10000 === 0) console.log(JSON.stringify({ seconds: elapsed(), context, stats, wallChecks, best, bestSupported }));
      if (stats.built >= cutoff) throw stopped;
    } });
    const save = process.argv.find((arg) => arg.startsWith("--save-route="))?.slice("--save-route=".length);
    if (save && result.status === "feasible") {
      writeFileSync(save, JSON.stringify(toSavedRoute(result), null, 2) + "\n", { flag: "wx" });
    }
    const selected = result.status === "feasible" ? { topology: result.topologyId, tier: result.searchTier,
      status: checkPortNetwork(result.route, site).status, estimatedCost: result.estimatedCost,
      yellow: !!result.yellowAlternative, stationSweepScope: result.stationSweepScope, stationSweepStatus: result.stationSweepStatus,
      mainStations: result.mainStations, construction: result.construction,
      optimizationComplete: result.optimizationComplete, unresolvedBoxes: result.unresolvedBoxes } : undefined;
    // Compare the selection to the cheapest near-contact neighbor one grid step away.
    const chosen = selected?.construction?.wyes.filter(w => w.onMain) ?? [];
    const nearContact = nearContacts.filter(({ wyes }) => {
      if (wyes.length !== chosen.length) return false;
      const deltas = chosen.map(w => {
        const match = wyes.find(v => v.id === w.id);
        return match ? Math.hypot(match.point.x - w.point.x, match.point.z - w.point.z) : Infinity;
      }).filter(d => d > 1e-6);
      return deltas.length === 1 && Math.abs(deltas[0] - 0.25) < 1e-6;
    }).sort((a, b) => a.cost - b.cost)[0];
    console.log(JSON.stringify({ seconds: elapsed(), status: result.status, selected, nearContact, roomiest, comparison, stats, wallChecks, best, bestSupported, boxes: result.stats,
      stages: result.tierSearchStats?.map(({ inputVariant, stage, status, stats }) => ({ inputVariant, stage, status, stats })) }));
  } catch (error) {
    if (error !== stopped) throw error;
    console.log(JSON.stringify({ seconds: elapsed(), complete: false, stats, wallChecks, best, bestSupported }));
  }
} else {
  // Fixed-station diagnostic from the PR #17 review. No search pruning or opening proposals.
  const drops = assignWallDrops(input);
  const counts = { dry: { tried: 0, ...summary() }, wet: { tried: 0, ...summary() } };
  const fixed = (value: number) => ({ min: value, max: value });
  for (const topology of enumerateSharedSegmentTopologies(input.fixtures, input.maxTopologies).topologies) {
    const stats = counts[topology.ventModes["fixture-4"]];
    stats.tried++;
    const box: RangeBox = {};
    topology.junctionOrder.forEach((id, i) => {
      const x = [80, 92, 104, 116][i] - 72;
      box[`station.${id}.x`] = fixed(x);
      box[`station.${id}.y`] = fixed(-6 - x / 48);
      box[`station.${id}.z`] = fixed(0);
      if (drops.has(id)) box[`wallDrop.${id}.along`] = fixed(drops.get(id)!);
    });
    const network = materializeHoleChainCandidate(input, topology, box);
    if (network) tally(stats, checkPortNetwork(network, site));
  }
  console.log(JSON.stringify({ seconds: elapsed(), counts }, null, 2));
}
