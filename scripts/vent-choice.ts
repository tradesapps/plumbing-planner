import { ventChoice } from "../src/pass/vent-choice";
import { wallPacket } from "../src/pass/drop-b";
import { crossingRecord } from "../src/pass/cross-b";
// Internal audit including exceptions. No allowance-only download.
for (const extra of [1.5625, 1.57, 1.5707, 1.571, 1.572, 1.59375]) {
  const x = ventChoice(extra, 512, false);
  const { initial } = x.main;
  for (const t of x.trials) {
    const a = t.q.row.fixed;
    const packet =
      t.seat?.pass && t.status !== "blocked"
        ? {
            ...wallPacket(t.q, undefined, true, "print", "left"),
            ...crossingRecord(t.over, t.seat),
            pins: {
              hold: "b",
              fixedFeed: initial.B.pipes.feed,
              initialB: initial.B.pipes.diagonal,
            },
          }
        : null;
    console.log(
      JSON.stringify({
        extra,
        i: t.i,
        cut: t.cut,
        status: t.status,
        floor: t.floor,
        vent: [a.seat, a.end],
        out: a.out,
        holes: a.hits.map((h) => h.p),
        packet,
      }),
    );
  }
}
