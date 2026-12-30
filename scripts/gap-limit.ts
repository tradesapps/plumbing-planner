import { gapLimit } from "../src/triple/gap-limit";
import type { Challenge } from "../src/triple/return-batch";
import inputs from "../tests/triple/returns/B-inputs.json";
for (const q of inputs as Challenge[]) {
  if (!["B05", "B26", "B29"].includes(q.id)) continue;
  for (const source of ["print", "family"] as const) {
    const { p, blocked, ...r } = gapLimit({ ...q, s: { ...q.s, source } });
    console.log(
      JSON.stringify({
        id: q.id,
        source,
        ...r,
        s: p?.s,
        build: p?.build,
        open: blocked?.tested.filter((t) => t.status !== "excluded"),
      }),
    );
  }
}
