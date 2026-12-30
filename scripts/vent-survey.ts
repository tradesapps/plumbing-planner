import { ventSurvey } from "../src/pass/vent-survey";
import { wallPacket } from "../src/pass/drop-b";
import { crossingRecord } from "../src/pass/cross-b";
import { solveHeldB } from "../src/pass/tandem";
const { initial } = solveHeldB({ a: 111, b: 115 });
for (const depth of [1.571, 1.59375, 1.609375, 1.625, 1.75])
  for (const r of [1 / 128, 1 / 64, 1 / 32, 1 / 16])
    for (const held of [true, false]) {
      const q = ventSurvey(depth, r, held);
      function measured(v: typeof q.baseline | null) {
        if (!v) return null;
        const { t, status, reserve, wall, gap } = v;
        if (!t.seat?.pass) return { status, floor: t.floor };
        return {
          status,
          reserve,
          wall,
          gap,
          packet: {
            ...wallPacket(t.q, undefined, true, "print", "left"),
            ...crossingRecord(t.over, t.seat),
            pins: {
              hold: "b",
              fixedFeed: initial.B.pipes.feed,
              initialB: initial.B.pipes.diagonal,
            },
          },
        };
      }
      console.log(
        JSON.stringify({
          depth,
          r,
          held,
          full: q.full.status,
          physical: q.physical.status,
          baseline: measured(q.baseline),
          best: measured(q.best),
        }),
      );
    }
