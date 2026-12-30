import { unit } from "../src/bay/bounds";
import { discoverRoll } from "../src/pass/roll-screen";
import {
  reverse,
  reverseInput,
  reverseExample,
  nearTurn,
  reversePacket,
} from "../src/pass/reverse";
import { initial } from "../src/pass/plumb";
import { exampleWall } from "../src/pass/vent";
import { receiverFromJob } from "../src/pass/receiver";
import { readWall } from "../src/pass/vent";
import fs from "node:fs";
const data = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : null;
const r = data ? receiverFromJob(data) : reverseExample();
const base = reverseInput(
  r,
  data ? readWall(data.job) : exampleWall,
  data?.job,
);
import { searchBridge } from "../src/pass/bridge-search";
const rows = [];
const reserve = Number(process.env.RESERVE ?? 0);
for (const source of ["print", "table"] as const)
  for (const side of [-1, 1] as const)
    for (const spacing of data ? [0] : [0, 15, 14.8])
      for (const entry of ["angled", "square"] as const) {
        const low = spacing
          ? {
              ...base,
              bay: { ...base.bay, studs: [-4.75 - spacing, -4.75, 8] },
            }
          : base;
        const settings = {
          ...initial,
          pitch: 0.25,
          side,
          source,
          deck: data
            ? data.job.subfloorLayerIn * data.job.subfloorLayers
            : 0.75,
          required: Number(data?.job.constraints?.trapBottomClearanceIn ?? 0),
        };
        const choice = { ...nearTurn, roll: 0 };
        if (process.env.BRIDGE === "1") {
          const q = searchBridge(
            reverse(r, settings, low, choice),
            entry,
            6,
            reserve,
          );
          rows.push({
            reserve,
            r,
            settings,
            choice,
            low,
            entry,
            spacing,
            unit: Number(unit),
            status: q.status,
            visits: q.visits,
            cells:
              q.status === "excluded"
                ? q.blocked.map(({ u, span, reason }) => ({
                    a: Number(u.lo),
                    b: Number(u.hi),
                    span: [Number(span.lo), Number(span.hi)],
                    reason,
                  }))
                : [],
            witness: q.hit ? reversePacket(q.hit) : null,
          });
          continue;
        }
        const q = discoverRoll(
          reverse(r, settings, low, choice),
          entry,
          6,
          4096,
          reserve,
        );
        rows.push({
          reserve,
          r,
          settings,
          choice,
          low,
          entry,
          spacing,
          unit: Number(unit),
          coarse: q.coarse,
          excluded: q.excluded,
          stopped: q.stopped,
          visits: q.visits,
          cells: q.cells.map(({ a, b, ...rest }) => ({
            a: Number(a),
            b: Number(b),
            ...rest,
          })),
          witnesses: q.witnesses.map((o) => reversePacket(o.result)),
        });
      }
console.log(JSON.stringify(rows));
