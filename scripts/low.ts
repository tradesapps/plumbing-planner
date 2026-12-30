import fs from "node:fs";
import { demo, receiverFromJob } from "../src/pass/receiver";
import { initial } from "../src/pass/plumb";
import { exampleWall, readWall } from "../src/pass/vent";
import { defaultLow, levelReturn, lowReturn, lowPacket } from "../src/pass/low";
const arg = process.argv[2];
const data = arg ? JSON.parse(fs.readFileSync(arg, "utf8")) : null;
const r = data ? receiverFromJob(data) : demo();
const base = defaultLow(r, data ? readWall(data.job) : exampleWall, data?.job);
const samples = [];
for (const source of ["print", "table"] as const)
  for (const side of [-1, 1] as const)
    for (const cut of [1.375, 1.5, 2.5, 4.5]) {
      const cfg = {
        ...initial,
        side,
        source,
        deck: data ? data.job.subfloorLayerIn * data.job.subfloorLayers : 0.75,
        required: Number(data?.job.constraints?.trapBottomClearanceIn ?? 0),
      };
      const low = { ...base, cut };
      const best = levelReturn(r, cfg, low);
      console.error(
        source,
        side,
        cut,
        "balanced gap",
        best.trial.balance,
        "in, height band",
        best.window,
      );
      if (!best.window) continue;
      for (const arm of [9, 21, 47])
        for (const fraction of [0, 0.35, 1])
          for (const k of [0.001, 0.25, 0.5, 0.75, 0.999]) {
            const pitch =
              best.window.lo + k * (best.window.hi - best.window.lo);
            const b = lowReturn(
              r,
              { ...cfg, fraction, pitch },
              { ...low, arm },
            );
            if (b.status === "exception" || b.status === "allowance")
              samples.push(lowPacket(b));
            else console.error("Other check", arm, fraction, pitch, b.status);
          }
    }
console.log(JSON.stringify(samples));
