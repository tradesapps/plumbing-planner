import { referenceFit } from "../src/triple/reference-fit";
import type { Challenge } from "../src/triple/return-batch";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  if (q.group === "shallow") continue;
  const { printed, held, p, kind, tested } = referenceFit(q, 0.25);
  console.log(
    JSON.stringify({
      id: q.id,
      kind,
      printed: printed ? { s: printed.s, build: printed.build } : null,
      held: held
        ? { error: held.error, fail: held.fail, cuts: held.cuts }
        : null,
      tested,
      s: p?.s,
      build: p?.build,
    }),
  );
}
