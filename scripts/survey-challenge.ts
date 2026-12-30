// Only the site and the two rounded projections are passed to the solver.
// scripts/survey_reference.py generates blind inputs, then replays each row.
import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { settings, solve, serialize } from "../src/paired/trial";
import { modes, type Mode } from "../src/paired/survey";

const [source, out] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(source, "utf8"));
const start = performance.now();
writeFileSync(out, "", { flag: "wx" });
const groups = Object.keys(modes) as Mode[];
let n = 0;
for (const { site, id, run, drop, step } of rows) {
  for (const mode of groups) {
    const t = solve({
      ...settings,
      site,
      policy: "roomier",
      reading: { run, drop, step, mode },
    });
    const { settings: s, selected, ends, survey, probes } = serialize(t);
    appendFileSync(
      out,
      JSON.stringify({
        id,
        s,
        selected,
        ends,
        survey,
        probes,
        cutoff: t.query.cutoff,
      }) + "\n",
    );
  }
  if (++n % 32 === 0)
    console.error(
      n,
      "sites",
      ((performance.now() - start) / 1000).toFixed(2),
      "seconds",
    );
}
