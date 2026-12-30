import fs from "node:fs";
import { gaugeTrial, observation } from "../src/pass/gauge-trial";
import { gauge } from "../src/pass/gauge";
import { continuous } from "../src/pass/gauge-bound";
const data = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : undefined;
const t = gaugeTrial(data);
const h = t.trial.h,
  rows = [];
for (const drift of [
  0,
  ...[
    0.0625, 0.1, 0.125, 0.15, 0.1875, 0.21875, 0.25, 0.3125, 0.375, 0.5,
  ].flatMap((x) => [x, -x]),
])
  for (const source of ["table", "print"] as const)
    for (const error of [0, 1 / 32, 1 / 16]) {
      const fixed = gauge(t, observation(0, 0, drift));
      rows.push({ drift, ...continuous(h, fixed, error, source) });
    }
console.log(JSON.stringify({ r: h.r, settings: h.settings, low: h.low, rows }));
