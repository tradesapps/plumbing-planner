import { tandem } from "../src/pass/tandem";
import { bridge, bridgePacket, lowerStop } from "../src/pass/cross-b";
import { dropB } from "../src/pass/drop-b";
import { seatB } from "../src/pass/seat-b";
const cases = [];
for (const b of [95, 111, 120]) {
  const q = tandem({ a: 138, b }),
    d = dropB(q, undefined, true, "print", lowerStop);
  const x = bridge(q, d, "seat");
  for (const plan of ["whole", "staged"] as const)
    for (const headroom of [0.6875, 0.75, 0.8125, 27 / 32, 0.875]) {
      const r = seatB(x, headroom, plan);
      const packet = r.pass
        ? {
            ...bridgePacket(q, undefined, true, "seat", undefined, {
              plan,
              headroom,
            }),
            pins: {
              hold: "b",
              fixedFeed: d.feedCut,
              initialA: q.A.pipes.diagonal,
              initialB: q.B.pipes.diagonal,
            },
          }
        : null;
      cases.push({ r, packet });
    }
}
console.log(JSON.stringify(cases));
