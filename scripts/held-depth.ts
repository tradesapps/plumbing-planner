import { heldDepth } from "../src/triple/held-depth";
import { flexFour } from "../src/triple/flex-four";
import type { Challenge } from "../src/triple/return-batch";
import { readFileSync } from "node:fs";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
const cases = [...a, ...b] as Challenge[];
for (const line of readFileSync(0, "utf8").trim().split("\n")) {
  const r = JSON.parse(line);
  const q = cases.find((q) => q.id === r.id)!;
  const result = heldDepth(q, r.original);
  const sample = r.original !== r.fixed ? flexFour(q, r.original) : undefined;
  console.log(
    JSON.stringify({
      id: q.id,
      held: r.original,
      result,
      trial: sample && {
        tried: sample.tried,
        checked: sample.checked,
        found: !!sample.box,
      },
    }),
  );
}
