import { windowBound } from "../src/triple/window-bound";
import { type Challenge } from "../src/triple/return-batch";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  const result = windowBound(q);
  if (result) console.log(JSON.stringify({ id: q.id, ...result }));
}
