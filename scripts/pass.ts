import fs from "node:fs";
import { fromJob } from "../src/pass/profile";
import { check, first } from "../src/pass/check";

const data = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const p = fromJob(data);
const rows = [
  first,
  { ...first, extra: 0.125 },
  { ...first, uncertainty: 0.125 },
  { ...first, uncertainty: 0.3125 },
  { ...first, model: "regraded" as const },
  { ...first, extra: 0.125, model: "regraded" as const },
].map((test) => {
  const t = { ...test, grade: p.grade };
  const { state, span, edge, estimate, center, faces } = check(p, t);
  return {
    t,
    state,
    span,
    edge,
    estimate,
    center: center.center,
    faces: faces.faces,
  };
});
console.log(JSON.stringify({ p, rows }, null, 2));
