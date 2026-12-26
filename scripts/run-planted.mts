import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { cases } from "./planted/cases";
import { checkPortNetwork, type PortNetwork, type PortNetworkCheck } from "../src/lane3/port-network-checker";
import { searchPortNetworks, type PortNetworkSearchResult } from "../src/lane3/port-network-search";
import { parseLane3RouteText } from "../src/lane3/route-load";
import { toSavedRoute } from "../src/lane3/saved-route";

const suite = cases();
type Case = typeof suite[number];
const budgets = [25, 3000, 12000, 100000, 400000];
const root = "findings/planted";
const write = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
const passes = (c: PortNetworkCheck) => (c.status === "screened" || c.status === "needs_review") &&
  !c.violations.length && !c.unsupportedRules.length && c.needsReview.every(f => f.rule !== "wet-vent air path");
function findings({ graphs, ...rest }: PortNetworkCheck) { return rest; }

// Keep only the first file for a repeated route within a case and role.
// A diagnostic sample can never stand in for a solver return.
const files = new Map<string, string>();
function save({name, job}: Case, label: string, network: PortNetwork) {
  const key = JSON.stringify([name, label.split("-")[0], network]);
  const file = files.get(key) ?? name + "/" + label + ".json";
  if (!files.has(key)) write(root + "/" + file, { title: name + " / " + label + " (" + job.material + ")",
    coordinateNotes: ["World inches. Select " + job.material + " on the active job."],
    network, siteOverride: job.site });
  files.set(key, file);
  const loaded = parseLane3RouteText(readFileSync(root + "/" + file, "utf8"));
  assert.deepEqual(loaded.siteOverride, job.site);
  assert(loaded.checkerNetwork);
  return { file, replay: findings(checkPortNetwork(loaded.checkerNetwork, job.site, job.material)) };
}

// Validate every witness before starting any search. Inputs contain only authored
// endpoints and site data, and are deserialized separately for each run.
for (const example of suite) {
  const {name, job, network} = example;
  mkdirSync(root + "/" + name, {recursive: true});
  write(root + "/" + name + "/input.json", job);
  const check = checkPortNetwork(network, job.site, job.material);
  assert(passes(check), name + " failed preflight");
  const plant = save(example, "planted", network);
  assert.deepEqual(plant.replay, findings(check));
  write(root + "/" + name + "/preflight.json", plant.replay);
}

function run(example: Case, maxBoxes: number) {
  const {name, job} = example;
  const input: Case["job"] = JSON.parse(readFileSync(root + "/" + name + "/input.json", "utf8"));
  const settings = {maxBoxes, maxTopologies: 10000, coarseStepIn: 12};
  // The box budget alone does not bound the number of networks per box.
  // Record a separate stopping condition. Never count an observer sample as a return.
  const limit = maxBoxes === 400000 || maxBoxes === 6000 ? 40000 : 10000;
  const stop = new Error("candidate budget");
  let checked = 0, fewest = Infinity, reviews = Infinity;
  let best: PortNetwork | undefined;
  let result: PortNetworkSearchResult | undefined;
  const counts = new Map<string, number>();
  const start = performance.now();
  try {
    result = searchPortNetworks({...input, ...settings, onCandidateEvaluated(network, c) {
      checked++;
      const errors = c.violations.length + c.unsupportedRules.length +
        c.needsReview.filter(f => f.rule === "wet-vent air path").length;
      for (const rule of new Set(c.violations.map(f => f.rule))) counts.set(rule, (counts.get(rule) ?? 0) + 1);
      if (errors < fewest || (errors === fewest && c.needsReview.length < reviews)) {
        fewest = errors;
        reviews = c.needsReview.length;
        best = structuredClone(network);
      }
      if (checked >= limit) throw stop;
    }});
  } catch (err) {
    if (err !== stop) throw err;
  }
  const runtimeMs = Math.round(performance.now() - start);
  const common = {name, ...settings, candidateLimit: limit, runtimeMs, checked,
    violationFrequency: Object.fromEntries([...counts].sort((a,b) => b[1] - a[1])),
    boxes: result?.stats.boxesExamined, rawStatus: result?.status ?? null,
    cutoff: !result ? "candidate" : result.status === "budget_exhausted" ? "solver" : null,
    topologyEnumeration: result?.topologyEnumerationStatus,
    stages: result?.tierSearchStats?.map(t => [t.stage ?? "tier-" + t.tier, t.status, t.stats.boxesExamined]),
  };
  if (result?.status !== "feasible") {
    return {...common, outcome: common.cutoff ? "budget_exhausted" : "miss", recovered: false,
      partial: best ? save(example, "partial-" + maxBoxes, best) : null};
  }
  const direct = checkPortNetwork(result.route, job.site, job.material);
  const returned = save(example, "returned-" + maxBoxes, toSavedRoute(result));
  assert.deepEqual(returned.replay, findings(direct));
  const agrees = result.verification.accepted === passes(direct) && result.verification.status === direct.status;
  return {...common, outcome: agrees ? "returned" : "mismatch", recovered: passes(direct),
    searchVerdict: result.verification.status, agrees, returned};
}

const totals = new Map(budgets.map(b => [b, 0]));
for (const example of suite) {
  const rows = [];
  for (const budget of budgets) {
    const row = run(example, budget);
    console.log(row.name, budget, row.runtimeMs, row.checked, row.rawStatus, row.outcome);
    if (row.recovered) totals.set(budget, totals.get(budget)! + 1);
    rows.push(row);
  }
  // Separate four-fixture diagnostic. Let the box cap bind before the
  // candidate cap so the solver can return its best route during refinement.
  if (example.job.fixtures.length === 4) rows.push(run(example, 6000));
  write(root + "/" + example.name + "/runs.json", rows);
}
for (const [budget, count] of totals) console.log(budget, count + "/" + suite.length, "recovered");
