import { readFileSync } from "node:fs";
import {
  findReturn,
  gradeReturn,
  type Challenge,
} from "../src/triple/return-batch";
const batch = process.argv[2];
if (!["A", "B", "C", "D"].includes(batch)) throw Error("Choose an input batch");
const inputs = JSON.parse(
  readFileSync("tests/triple/returns/" + batch + "-inputs.json", "utf8"),
) as Challenge[];
for (const q of inputs) {
  const { id } = q;
  const proof = gradeReturn(q);
  function trial(step: number) {
    const { p, screened, candidates } = findReturn(q, step);
    return { step, screened, candidates, build: p?.build ?? null };
  }
  console.log(JSON.stringify({ id, proof, trials: [trial(1), trial(0.25)] }));
}
