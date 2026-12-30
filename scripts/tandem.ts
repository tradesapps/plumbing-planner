import { solveTandem, tandemPacket } from "../src/pass/tandem";
const cases = [];
for (const a of [111, 115, 120, 124, 130, 135, 141])
  for (const b of [
    90, 100, 110, 115, 120, 125, 130, 131.5, 132, 133.5, 134, 140,
  ])
    for (const hold of ["a", "b", "both", "free"] as const) {
      const { initial: i, state, result } = solveTandem({ a, b }, hold);
      const pins = {
        hold,
        initialA: i.A.pipes.diagonal,
        initialB: i.B.pipes.diagonal,
      };
      cases.push({
        a,
        b,
        state,
        kind: i.kind,
        pins,
        crossing: i.collision ? i.crossing : null,
        packet: result ? { ...tandemPacket(result), pins } : null,
      });
    }
console.log(JSON.stringify(cases));
