import { room, visible } from "../src/triple/exposed";
import type { Challenge } from "../src/triple/return-batch";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  if (q.group === "shallow") continue;
  for (const gap of [1 / 16, 1 / 8, 1 / 4]) {
    const r = room(q, gap);
    const { p, tested, kind } = r;
    console.log(
      JSON.stringify({
        id: q.id,
        original: visible(r.original),
        gap,
        kind,
        tested,
        s: p?.s,
        build: p?.build,
      }),
    );
  }
}
