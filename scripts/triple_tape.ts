import { catalog } from "../src/triple/catalog";
import { onTape } from "../src/triple/tape";
const plans = catalog().flatMap((row) => (row.best ? [row.best] : []));
const rows = [1 / 16, 1 / 8, 1 / 4, 1 / 2].map((step) => {
  const attempts = plans.map((seed) => ({ seed, result: onTape(seed, step) }));
  const misses = attempts
    .filter((k) => !k.result.plans.length)
    .map((a) => a.seed.s.turns);
  const output = attempts.flatMap(({ result }) =>
    result.plans.map((p) => ({ s: p.s, build: p.build })),
  );
  return { source: "tape-" + step, misses, plans: output };
});
console.log(JSON.stringify(rows));
