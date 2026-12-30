// Batch adapter. Input is an array of {job,elbows,budget?}. The reference
// program owns its expected answers separately.
import fs from "node:fs";
import { search, type Limit } from "../src/bay/search";
import type { Job } from "../src/bay/model";

const inputs: (Limit & { job: Job })[] = JSON.parse(
  fs.readFileSync(process.argv[2], "utf8"),
);
const out = inputs.map(({ job, ...limit }) => {
  const { plans, ...counts } = search(job, limit);
  return {
    ...counts,
    paths: plans.map(({ groups, cuts }) => ({ groups, cuts })),
  };
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
