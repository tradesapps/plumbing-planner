import { readFileSync } from "node:fs";
import { analyze } from "../src/analyze.ts";
import { checkCases, formatTable, type CheckRow } from "../src/dwv/check.ts";
import { formatGraph } from "../src/dwv/graph.ts";
import { evaluateDwv } from "../src/dwv/rules.ts";
import { wallVariants } from "../src/dwv/variants.ts";
import { compareWeights, formatWeightTable } from "../src/dwv/weights.ts";
import { buildJobProject, type JobInput } from "../src/job.ts";

function thomasJob(): JobInput {
  const save = JSON.parse(readFileSync(new URL("../tests/fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")) as {
    job: JobInput;
  };
  return structuredClone(save.job);
}

const job = thomasJob();
const cases = [{ name: "thomas", job }, ...wallVariants(job)];

if (process.argv.includes("--weights")) {
  const weighed = compareWeights(cases);
  console.log(formatWeightTable(weighed.rows, weighed.flips));
  const lane = weighed.rows.find((row) => row.variant === "thomas" && row.router === "lane" && row.set === "base");
  const lowRolls = weighed.rows.some((row) => row.lowRolls.length > 0);
  const skewId = (line: string) => line.replace(/\s+\d+°[\s\S]*$/, "");
  const baseSkew = new Map<string, Set<string>>();
  for (const row of weighed.rows) {
    if (row.set !== "base") continue;
    baseSkew.set(`${row.variant}:${row.router}`, new Set(row.skews.map(skewId)));
  }
  const gained = weighed.rows.some((row) => {
    if (row.set === "base") return false;
    const base = baseSkew.get(`${row.variant}:${row.router}`) ?? new Set<string>();
    return row.skews.some((line) => !base.has(skewId(line)));
  });
  if ((lane && lane.red > 0) || weighed.flips.length > 0 || lowRolls || gained) process.exitCode = 1;
} else {
  const rows: CheckRow[] = checkCases(cases);
  console.log(formatTable(rows));
  const squared = rows.filter((row) => row.square.length);
  console.log(squared.length ? `\nsquare bores:\n${squared.map((row) => `  ${row.variant} ${row.router}: ${row.square.join(" | ")}`).join("\n")}` : "\nsquare bores: no extra fittings");
  const open = rows.filter((row) => {
    const [connected, total] = row.connected.split("/").map(Number);
    return connected < total;
  });
  console.log(
    open.length
      ? `\ndisconnected (${open.length}):\n${open.map((row) => `  ${row.variant} ${row.router} ${row.connected}: ${row.reasons.join(" | ") || row.failures}`).join("\n")}`
      : "\ndisconnected: none",
  );
  if (open.length) process.exitCode = 1;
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
}
