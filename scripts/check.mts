import { readFileSync } from "node:fs";
import { analyze } from "../src/analyze.ts";
import { checkCases, formatTable, type CheckRow } from "../src/dwv/check.ts";
import { formatGraph } from "../src/dwv/graph.ts";
import { evaluateDwv } from "../src/dwv/rules.ts";
import { wallVariants } from "../src/dwv/variants.ts";
import { buildJobProject, type JobInput } from "../src/job.ts";

function thomasJob(): JobInput {
  const save = JSON.parse(readFileSync(new URL("../tests/fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")) as {
    job: JobInput;
  };
  return structuredClone(save.job);
}

const job = thomasJob();
const rows: CheckRow[] = checkCases([{ name: "thomas", job }, ...wallVariants(job)]);
console.log(formatTable(rows));

if (process.argv.includes("--dump")) {
  const lane = structuredClone(job);
  lane.router = "lane";
  const built = buildJobProject(lane);
  if (built.ok) {
    const report = evaluateDwv(built.project, analyze(built.project));
    console.log("\n# lane graph");
    console.log(formatGraph(report.graph));
    console.log("\n# reds");
    for (const item of report.hits.filter((hit) => hit.status === "red")) console.log(`${item.ruleId}\t${item.explanation}`);
  }
}

const lane = rows.find((row) => row.variant === "thomas" && row.router === "lane");
if (lane && lane.red > 0) process.exitCode = 1;
