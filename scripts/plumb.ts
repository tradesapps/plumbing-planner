import fs from "node:fs";
import { demo, receiverFromJob } from "../src/pass/receiver";
import { plumb, initial, plumbPacket } from "../src/pass/plumb";
const arg = process.argv[2];
const data = arg ? JSON.parse(fs.readFileSync(arg, "utf8")) : null;
const r = data ? receiverFromJob(data) : demo();
const samples = [];
for (const source of ["print", "table"] as const)
  for (const side of [-1, 1] as const)
    for (let i = 0; i <= 100; i++) {
      const trial = plumb(r, {
        ...initial,
        source,
        side,
        fraction: i / 100,
        deck: data ? data.job.subfloorLayerIn * data.job.subfloorLayers : 0.75,
        required: data
          ? Number(data.job.constraints?.trapBottomClearanceIn ?? 0)
          : 0,
      });
      samples.push(plumbPacket(trial));
    }
console.log(JSON.stringify(samples));
