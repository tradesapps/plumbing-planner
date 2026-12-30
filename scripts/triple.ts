// Feed only the recipe and declared inputs to the Python replay.
import { catalog, control } from "../src/triple/catalog";
const result = [];
for (const source of ["print", "revit324"] as const) {
  const rows = catalog({ ...control, source });
  const plans = rows.flatMap((r) =>
    r.passes.map((p) => ({ s: p.s, build: p.build })),
  );
  result.push({
    source,
    orders: rows.length,
    seen: rows.reduce((n, r) => n + r.replayed, 0),
    kept: plans.length,
    plans,
  });
}
console.log(JSON.stringify(result));
