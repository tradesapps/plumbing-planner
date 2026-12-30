import { bridge, bridgePacket, lowerStop } from "../src/pass/cross-b";
import { dropB } from "../src/pass/drop-b";
import { tandem } from "../src/pass/tandem";
const q = tandem({ a: 128, b: 100 });
const d = dropB(q, undefined, true, "print", lowerStop);
const out = [];
for (let ticks = 62; ticks <= 82; ticks++)
  for (const mark of ["middle", "degrees", "halves"] as const) {
    const setting = { ticks, mark };
    const c = bridge(q, d, "tape", setting);
    const packet = c.pass
      ? {
          ...bridgePacket(q, undefined, true, "tape", setting),
          pins: {
            hold: "b",
            fixedFeed: q.B.pipes.feed,
            initialB: q.B.pipes.diagonal,
            initialA: q.A.pipes.diagonal,
          },
        }
      : null;
    out.push({ tape: c.tape, packet });
  }
console.log(JSON.stringify(out));
