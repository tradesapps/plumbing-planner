import fs from "node:fs";
import { gaugeTrial, observation } from "../src/pass/gauge-trial";
import { refit, refitPacket } from "../src/pass/refit";
const data = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : undefined;
const t = gaugeTrial(data);
const rows = [];
let recovered = 0,
  side = 0,
  miss = 0,
  complete = 0;
for (const xyz of [
  [0, 0, 0],
  [0, -0.125, 0],
  [0, -0.25, 0],
  [0.21875, 0, 0],
  [0, 0, 0.25],
  [0.1875, -0.125, -0.03125],
  [-0.1, -0.0625, 0],
  [-0.21, 0, 0.0625],
] as const)
  for (const error of [0, 1 / 32])
    for (const reference of ["table", "print"] as const) {
      const q = refit(t, observation(xyz[0], xyz[1], xyz[2]), error, reference);
      if (q.clear) {
        complete++;
        if (q.base.margin < 0) recovered++;
        if (!q.center?.count) side++;
      } else miss++;
      rows.push(refitPacket(q));
    }
console.error({ complete, recovered, side, miss });
console.log(JSON.stringify(rows));
