import { readFileSync } from "node:fs";
import { recoverReturn, type Challenge } from "../src/triple/return-batch";
const batch = process.argv[2];
if (!["A", "B", "C", "D"].includes(batch)) throw Error("Choose an input batch");
const inputs = JSON.parse(
  readFileSync("tests/triple/returns/" + batch + "-inputs.json", "utf8"),
) as Challenge[];
for (const q of inputs) {
  const { p, proof, probes, screened } = recoverReturn(q);
  console.log(
    JSON.stringify({
      id: q.id,
      proof,
      trials: [{ step: "guided", screened, probes, build: p?.build ?? null }],
    }),
  );
}
