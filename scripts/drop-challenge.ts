import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { solve, settings, serialize } from "../src/paired/trial";
import { collision, fixedMargins } from "../src/paired/drop-panel";

const [input, out] = process.argv.slice(2);
const rows = readFileSync(input, "utf8").trim().split("\n");
writeFileSync(out, "", { flag: "wx" });
const start = performance.now();
let i = 0;
for (const line of rows) {
  const { id, site, pins, vents } = JSON.parse(line);
  for (const locked of [true, false]) {
    const t = solve({
      ...settings,
      site: locked ? { ...site, vents } : site,
      pins,
      policy: "both",
    });
    const { air, spare } = fixedMargins(t, "B")!;
    const { selected, ends } = serialize(t);
    appendFileSync(
      out,
      JSON.stringify({
        id,
        locked,
        air,
        spare,
        hit: !!collision(t),
        cutoff: t.query.cutoff,
        selected,
        ends,
      }) + "\n",
    );
  }
  if (++i % 400 === 0) {
    console.error(
      i * 2,
      "trials",
      ((performance.now() - start) / 1000).toFixed(2),
      "seconds",
    );
  }
}
