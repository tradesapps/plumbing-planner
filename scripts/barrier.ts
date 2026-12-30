import { barrier } from "../src/pass/barrier";
const rows = [];
for (let b = 90; b <= 141; b += 0.25)
  for (const lift of [-0.125, 0, 0.0625, 0.125, 0.25, 0.5, 1])
    for (const sep of [0.25, 1]) rows.push(barrier(b, lift, sep));
console.log(JSON.stringify(rows));
