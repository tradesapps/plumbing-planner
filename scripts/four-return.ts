import { fourth } from "../src/triple/four-return";
import type { Challenge } from "../src/triple/return-batch";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of b as Challenge[]) {
  if (!["B05", "B26", "B29"].includes(q.id)) continue;
  const r = fourth({ ...q, s: { ...q.s, source: "family" } }, 0.25);
  const p = r.p;
  console.log(
    JSON.stringify({
      id: q.id,
      status: r.status,
      probes: r.probes,
      least: r.bound.least,
      s: p?.s,
      build: p?.build,
      bay: p?.check.bay,
      clearance: p?.check.pairs.margin,
    }),
  );
}
