import fs from "node:fs";
import { fallBudget } from "../src/pass/fall-budget";
import { receiverFromJob, demo, exact } from "../src/pass/receiver";
const arg = process.argv[2];
if (arg === "--controls") {
  const fixtures = JSON.parse(fs.readFileSync(0, "utf8"));
  let checked = 0;
  for (const { site, source } of fixtures) {
    for (let i = 0; i < site.section.gates.length; i++) {
      const q = fallBudget(site, i, site.section.gates.length - 1, source);
      if (!q || q.withFittings > 0)
        throw Error("Excluded a constructed path " + checked);
      checked++;
    }
  }
  console.log(fixtures.length, "constructions,", checked, "suffixes retained");
} else {
  const site = arg
    ? receiverFromJob(JSON.parse(fs.readFileSync(arg, "utf8")))
    : demo();
  const last = site.section.gates.length - 1;
  for (const source of ["print", "table"] as const) {
    for (const i of [last, 0])
      console.log(
        fallBudget(site, i, last, source, { ...exact, mainError: 0.125 }),
      );
  }
}
