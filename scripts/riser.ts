import fs from "node:fs";
import { initial } from "../src/pass/plumb";
import { exampleWall, readWall } from "../src/pass/vent";
import { receiverFromJob } from "../src/pass/receiver";
import {
  reverse,
  reverseInput,
  reverseExample,
  nearTurn,
  checkReverse,
} from "../src/pass/reverse";
import { elbows, riser, riserPacket, singleRoll } from "../src/pass/riser";
const data = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : null;
const r = data ? receiverFromJob(data) : reverseExample();
const low = reverseInput(r, data ? readWall(data.job) : exampleWall, data?.job);
const packets = [];
let count = 0,
  heldHits = 0,
  earlyOnly = 0,
  cutHits = 0;
for (const source of ["print", "table"] as const)
  for (const side of [1, -1] as const)
    for (const sign of [-1, 1])
      for (const a of [
        singleRoll(22.5),
        36,
        37.5,
        39,
        40,
        41,
        43,
        singleRoll(45),
      ]) {
        const h = reverse(
          r,
          {
            ...initial,
            pitch: 0.25,
            side,
            source,
            deck: data
              ? data.job.subfloorLayerIn * data.job.subfloorLayers
              : 0.75,
            required: Number(data?.job.constraints?.trapBottomClearanceIn ?? 0),
          },
          low,
          { ...nearTurn, roll: a * sign },
        );
        const t = checkReverse(h, "angled", 6);
        for (const e of elbows(h)) {
          count++;
          const fixed = riser(t, e);
          if (fixed.pass) {
            packets.push(riserPacket(fixed));
            heldHits++;
          }
          const short = riser(t, e, false);
          if (short.pass) {
            cutHits++;
            if (!fixed.pass) earlyOnly++;
            packets.push(riserPacket(short));
          }
        }
      }
console.error({ count, heldHits, cutHits, earlyOnly });
console.log(JSON.stringify(packets));
