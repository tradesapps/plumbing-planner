import { readFile, mkdir, writeFile } from "node:fs/promises";
import bathroom from "../tests/fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import type { Lane3Site } from "../src/lane3/site";
import { toCheckerNetwork, type SavedRoute } from "../src/lane3/saved-route";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { drawNetworkViews } from "./lane3-svg";

const file = process.argv[2];
if (!file) throw new Error("Usage: npx vite-node scripts/check-lane3-network.mts <network.json> [output-prefix] [--baseline]");
const baseline = process.argv.includes("--baseline");
const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxTopologies: 1, maxBoxes: 1, coarseStepIn: 12 });
if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
const parsed = JSON.parse(await readFile(file, "utf8")) as SavedRoute | {
  network: SavedRoute; coordinateNotes?: string[]; title?: string; siteOverride?: Lane3Site;
};
const wrapped = "network" in parsed;
const network = toCheckerNetwork(wrapped ? parsed.network : parsed);
const notes = wrapped ? parsed.coordinateNotes ?? [] : [];
const title = wrapped ? parsed.title ?? file : file;
const site = !baseline && wrapped && parsed.siteOverride ? parsed.siteOverride : adapted.site;
const checked = checkPortNetwork(network, site);
const report = {
  input: file,
  title,
  framingVariant: baseline ? "baseline measured JobInput framing" : wrapped && parsed.siteOverride ? "estimated medicine-cabinet framing sidecar" : "baseline measured JobInput framing",
  coordinateNotes: notes,
  status: checked.status,
  violations: checked.violations.map(({ rule, objectId, message, measured, required }) =>
    ({ rule, objectId, message, measured, required })),
  warnings: checked.warnings.map(({ rule, objectId, message, measured, required }) =>
    ({ rule, objectId, message, measured, required })),
  needsReview: checked.needsReview.map(({ rule, objectId, message, measured, required }) =>
    ({ rule, objectId, message, measured, required })),
  unsupportedRules: checked.unsupportedRules,
};
console.log(JSON.stringify(report, null, 2));
const prefix = process.argv.slice(3).find((argument) => !argument.startsWith("--")) ?? "findings/phase6/hand-built-route";
await mkdir(prefix.slice(0, Math.max(0, prefix.lastIndexOf("/"))) || ".", { recursive: true });
await drawNetworkViews(network, site,
  [...checked.violations, ...checked.needsReview, ...checked.warnings], prefix,
  `${title} — ${checked.status}`,
  `Estimated coordinates are noted in the JSON sidecar. Violations: ${checked.violations.length}; review: ${checked.needsReview.length}; unsupported: ${checked.unsupportedRules.length}.`);
await writeFile(`${prefix}-report.json`, JSON.stringify(report, null, 2));
