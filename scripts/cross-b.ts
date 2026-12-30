import { solveTandem } from "../src/pass/tandem";
import { bridgePacket } from "../src/pass/cross-b";
import { combine } from "../src/pass/combine";
const output = [];
for (const a of [111, 120, 141])
  for (const b of [90, 100, 115, 134, 141]) {
    const { result, initial } = solveTandem({ a, b }, "b");
    const tie = combine({ a, b }, "b").proposal;
    const pins = {
      hold: "b",
      initialA: initial.A.pipes.diagonal,
      initialB: initial.B.pipes.diagonal,
    };
    for (const key of ["tight", "chase", "rolled", "roomy"]) {
      if (result)
        for (const held of [false, true])
          output.push({
            ...bridgePacket(result, undefined, held, key),
            pins: { ...pins, fixedFeed: held ? initial.B.pipes.feed : null },
          });
      if (tie)
        output.push({ ...bridgePacket(tie.layout, tie, false, key), pins });
    }
  }
console.log(JSON.stringify(output));
