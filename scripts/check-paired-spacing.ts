// Read independent Python fixtures. Compare the actual separation of the
// branch junctions with every applicable necessary upper bound.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { envelope } from "../src/paired/spacing";
const source = "scripts/pair_reference.py";
let checks = 0,
  minSlack = Infinity;
const totals = { centered: 0, reserve: 0, physical: 0 };
let sites = 0;
for (const option of [[], ["--transition"], ["--shifted"]]) {
  const cases = JSON.parse(
    execFileSync("python3", [source, ...option], { encoding: "utf8" }),
  );
  for (const { site, reference, id } of cases) {
    sites++;
    const { a, z } = reference.tubes.bridge;
    const distance = Math.hypot(a.x - z.x, a.y - z.y, a.z - z.z) + 5;
    for (const mode of ["centered", "reserve", "physical"] as const) {
      const result = envelope(site, mode, 64);
      if (result.excluded) totals[mode]++;
      if (
        reference.expected === "blocked" ||
        (mode !== "physical" && reference.expected !== "fit") ||
        (mode === "centered" && reference.axes)
      )
        continue;
      const bound = reference.cut ? result.jog : result.direct;
      assert(
        !bound.excluded && bound.upperMicros !== null,
        id + " " + mode + " excluded",
      );
      const spare = bound.upperMicros / 1e6 - distance;
      assert(spare >= 0, id + " " + mode + " too narrow");
      minSlack = Math.min(minSlack, spare);
      checks++;
    }
  }
}
console.log({ sites, checks, minSlack, totals });
