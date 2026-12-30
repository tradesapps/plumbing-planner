import { combine, combinedPacket } from "../src/pass/combine";
const cases = [];
for (const a of [111, 115, 120, 124, 130, 135, 141])
  for (const b of [
    90, 100, 110, 115, 120, 125, 130, 131.5, 132, 133.5, 134, 140,
  ])
    for (const hold of ["a", "b", "both", "free"] as const) {
      const { proposal, why } = combine({ a, b }, hold);
      cases.push({
        a,
        b,
        hold,
        why,
        packet: proposal ? combinedPacket(proposal) : null,
      });
    }
console.log(JSON.stringify(cases));
