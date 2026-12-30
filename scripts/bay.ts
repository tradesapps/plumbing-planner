// Batch adapter. Input is an array of {job,elbows,budget?,lateral?}. The reference
// program owns its expected answers separately.
import fs from "node:fs";
import { search, type Limit } from "../src/bay/search";
import { slide } from "../src/bay/slide";
import { audit } from "../src/bay/audit";
import type { Job } from "../src/bay/model";

const inputs: (Limit & { job: Job; lateral?: boolean; angular?: boolean })[] =
  JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const out = inputs.map(({ job, lateral, angular, ...limit }) => {
  const check = audit(job, limit, lateral ? "allowance" : "center", angular);
  if (lateral) {
    const { plans, ...counts } = slide(job, limit, 0.125, angular);
    return {
      ...counts,
      check,
      paths: plans.map(({ groups, cuts, offsets, floor }) => ({
        groups,
        cuts,
        offsets,
        floor,
      })),
    };
  }
  const { plans, ...counts } = search(job, limit);
  return {
    ...counts,
    check,
    paths: plans.map(({ groups, cuts }) => ({ groups, cuts })),
  };
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
