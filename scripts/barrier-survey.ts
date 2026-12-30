import { surveyBarrier } from "../src/pass/barrier";
const data = [];
for (let station = 125; station <= 141; station += 0.25)
  for (const lift of [0, 0.125, 0.25, 0.5, 0.75])
    for (const direct of [false, true])
      for (const occupied of [false, true])
        data.push(surveyBarrier(station, lift, 0.25, 0.25, direct, occupied));
console.log(JSON.stringify(data));
