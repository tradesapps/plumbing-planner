import fs from "node:fs";
import {
  gaugeTrial,
  gaugePacket,
  readings,
  observation,
} from "../src/pass/gauge-trial";
const data = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : undefined;
const rows = [];
let unsupported = 0;
for (const source of ["table", "print"] as const)
  for (const roll of [37.5, 39, 40, -40]) {
    let t;
    try {
      t = gaugeTrial(data, roll, source);
    } catch (e) {
      if ((e as Error).message !== "No supported upright at this roll") throw e;
      unsupported++;
      continue;
    }
    for (const r of [
      ...readings,
      { x: 0, z: 0, drift: -0.25 },
      { x: 0.05, z: -0.04, drift: -0.066 },
      { x: -0.1, z: 0.08, drift: 0.03 },
      { x: 0, z: 0.075, drift: 0 },
    ]) {
      rows.push(gaugePacket(t, observation(r.x, r.z, r.drift), 0.03125));
    }
  }
console.error({ unsupported });
console.log(JSON.stringify(rows));
