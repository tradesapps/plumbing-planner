import { wallPacket } from "../src/pass/drop-b";
import { solveTandem } from "../src/pass/tandem";
import { combine } from "../src/pass/combine";
const batch = [];
for (const a of [111, 120, 141])
  for (const b of [90, 100, 115, 134, 141]) {
    const { result, initial } = solveTandem({ a, b }, "b");
    const tie = combine({ a, b }, "b").proposal;
    for (const source of ["print", "table"] as const)
      for (const roll of source === "print"
        ? [
            ...[-0.057993, -3 / 64, -1 / 32, -0.028387].map((shift) => ({
              shift,
              bends: 3 as const,
            })),
            undefined,
            -5,
            "left" as const,
            "right" as const,
          ]
        : [
            { bends: 5 as const, shift: 0, forward: 1 / 32 },
            {
              bends: 5 as const,
              shift: 0.00091,
              forward: 0.00461,
              roll: 0.282,
            },
            -1,
            -2,
            -3,
            -4,
          ]) {
        const pins = {
          hold: "b",
          initialA: initial.A.pipes.diagonal,
          initialB: initial.B.pipes.diagonal,
        };
        if (result)
          for (const held of [false, true])
            batch.push({
              ...wallPacket(result, undefined, held, source, roll),
              pins: { ...pins, fixedFeed: held ? initial.B.pipes.feed : null },
            });
        if (tie)
          batch.push({
            ...wallPacket(tie.layout, tie, false, source, roll),
            pins,
          });
      }
  }
console.log(JSON.stringify(batch));
