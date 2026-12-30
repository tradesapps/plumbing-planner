import type { Challenge } from "../src/triple/return-batch";
import { onGrade } from "../src/triple/four-return";
import { lateralFloor } from "../src/triple/depth-floor";
import b from "../tests/triple/returns/B-inputs.json";
const example = (b as Challenge[]).find((t) => t.id === "B05")!;
const q: Challenge = { ...example, s: { ...example.s, source: "family" } };
const p = onGrade(q, 0.125);
if (!p) throw Error("No grade-boundary witness");
const bound = lateralFloor(q.s, 0.146);
console.log(
  JSON.stringify({
    ...q,
    s: p.s,
    build: p.build,
    minimumExposed: 0.125,
    bound,
  }),
);
