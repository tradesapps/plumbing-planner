import { street } from "../src/triple/street";
const cases = [];
for (const source of ["print", "table"] as const)
  for (const side of [1, -1] as const)
    for (const depth of [4.9375, 4.99, 5, 5.0625, 5.125, 5.25, 6, 8.75])
      for (let i = 25; i <= 56; i++) {
        const { plan, input, check } = street({
          depth,
          side,
          short: i / 8,
          source,
        });
        cases.push({ plan, input, screened: check.screened });
      }
console.log(JSON.stringify(cases));
