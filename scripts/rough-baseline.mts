// Print the same problem list as the UI, separately from the graph check.
import { readFileSync } from "node:fs";
import { analyze } from "../src/analyze";
import { buildJobProject, type JobInput } from "../src/job";
import { collectProblems } from "../src/problems";
import { evaluateDwv, tally } from "../src/dwv/rules";

const { job } = JSON.parse(
  readFileSync(new URL("../tests/fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8"),
) as { job: JobInput };

for (const router of ["classic", "lane"] as const) {
  for (const strictUpc of [false, true]) {
    const input = structuredClone(job);
    input.router = router;
    input.constraints.strictUpc = strictUpc;
    const result = buildJobProject(input);
    if (!result.ok) throw Error(JSON.stringify(result.errors));
    const analysis = analyze(result.project);
    const problems = collectProblems(result.project, analysis, result.problems);
    const failures = problems.filter(p => p.severity === "fail");
    const deviations = problems.filter(p => p.severity === "deviation");
    // Isolate reclassification of existing messages from rebuilding the route.
    const rescored = collectProblems({
      ...result.project,
      constraints: { ...input.constraints, strictUpc: true },
    }, analysis, result.problems);
    console.log(JSON.stringify({
      router, strictUpc, failures: failures.length, deviations: deviations.length,
      strictListFailuresOnSameRoute: rescored.filter(p => p.severity === "fail").length,
      graph: tally(evaluateDwv(result.project, analysis).hits),
      messages: problems.map(({ severity, message }) => ({ severity, message })),
    }));
  }
}
