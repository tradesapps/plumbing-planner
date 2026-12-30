import { heightRange, measure, uncertainty } from "../src/triple/height-range";
import type { Challenge } from "../src/triple/return-batch";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  if (q.group === "shallow") continue;
  const result = heightRange(q),
    p = result.p;
  const previous = result.nominal;
  const trials = p
    ? (["print", "family"] as const).flatMap((source) =>
        [-1, -0.5, 0, 0.5, 1].map((m) => {
          const { s, build, ok } = measure(q, p, m * uncertainty, source);
          if (!ok) throw Error(q.id);
          return { s, build };
        }),
      )
    : null;
  console.log(
    JSON.stringify({
      id: q.id,
      status: result.status,
      previous: previous ? { s: previous.s, build: previous.build } : null,
      trials,
      triplesExcluded:
        result.status === "open" ? result.triplesExcluded : undefined,
    }),
  );
}
