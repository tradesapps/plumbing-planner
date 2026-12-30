import fs from "node:fs";
import { receiverFromJob } from "../src/pass/receiver";
import { exampleWall, readWall } from "../src/pass/vent";
import { initial } from "../src/pass/plumb";
import {
  checkReverse,
  nearTurn,
  reverse,
  reverseExample,
  reverseInput,
  reversePacket,
} from "../src/pass/reverse";
const arg = process.argv[2];
const data = arg ? JSON.parse(fs.readFileSync(arg, "utf8")) : null;
const r = data ? receiverFromJob(data) : reverseExample();
const base = reverseInput(
  r,
  data ? readWall(data.job) : exampleWall,
  data?.job,
);
const trials = [];
for (const source of ["print", "table"] as const)
  for (const span of [8.4, 8.6, 8.8])
    for (const roll of [39, 39.25, 39.5])
      for (let i = 0; i <= 12; i++) {
        const a = reverse(
          r,
          {
            ...initial,
            side: -1,
            source,
            pitch: 0.25,
            fraction: i / 12,
            deck: data
              ? data.job.subfloorLayerIn * data.job.subfloorLayers
              : 0.75,
            required: Number(data?.job.constraints?.trapBottomClearanceIn ?? 0),
          },
          base,
          { ...nearTurn, span, roll },
        );
        const t = checkReverse(a, "angled", 6);
        if (!t.fails.length) trials.push(reversePacket(t));
        else if (!i) console.error(source, roll, span, t.fails);
      }
console.log(JSON.stringify(trials));
