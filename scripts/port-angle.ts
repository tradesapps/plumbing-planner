import fs from "node:fs";
import { control, angleCheck, drawn } from "../src/pass/port-angle";
const file = process.argv[2];
const read = (row: unknown) => ({ row, measurement: angleCheck(row) });
if (file)
  console.log(
    JSON.stringify(read(JSON.parse(fs.readFileSync(file, "utf8"))), null, 2),
  );
else {
  const trials = [];
  for (const pitch of [false, true])
    for (const span of [3, 6, 12, 24])
      for (const error of [0, 1 / 64, 1 / 32, 1 / 16])
        trials.push(read(control(pitch, span, error)));
  console.log(
    JSON.stringify({ trials, drawing: [1, 1.25, 1.5, 2].map(drawn) }),
  );
}
