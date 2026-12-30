import { field } from "../src/pass/field";
import fs from "node:fs";
import {
  exact,
  receiverFromJob,
  receiver,
  demo,
  toMain,
} from "../src/pass/receiver";
const arg = process.argv[2];
if (arg === "--controls") {
  const data = JSON.parse(fs.readFileSync(0, "utf-8"));
  const tally: Record<string, number> = {};
  for (const [g, d, w, z, h, len, sign, k] of data) {
    const r = toMain(
      { x: 0, depth: 4, diameter: d, index: 1 },
      52,
      { x: w, z, depth: h, length: len, sign },
      g,
      9.25,
    );
    if (r.blocked !== (k === "short"))
      throw Error(JSON.stringify({ g, d, w, z, h, len, sign, k, r }));
    tally[k] = (tally[k] ?? 0) + 1;
  }
  console.log(tally);
} else {
  const site = arg
    ? receiverFromJob(JSON.parse(fs.readFileSync(arg, "utf8")))
    : demo();
  for (const x of [
    exact,
    { ...exact, centerError: 0.125 },
    { ...exact, mainError: 0.125, centerError: 0.125 },
    { ...exact, shift: 0.25 },
  ]) {
    const result = receiver(site, x);
    const f = field(site, site.section.gates.length - 1, 0, x);
    console.log({
      nearestStart: f.at.gap,
      nearestEnd: f.limit.gap,
      nearestThroughWood: f.limit.through,
      allRequired: f.multi.center.center.shortfall,
    });
    console.log({
      x,
      blocked: result.blocked,
      endDepth: result.endDepth,
      endZ: result.endZ,
      rows: result.rows.map((k) => [k.index, k.hole.low, k.under.low]),
    });
  }
}
