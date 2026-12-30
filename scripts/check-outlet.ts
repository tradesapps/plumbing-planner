// Read independent test definitions, verify coverage without candidate probes.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { coverage } from "../src/paired/spacing";
import { outletCover } from "../src/paired/outlet";
const out = [];
for (const { id, site, group } of JSON.parse(
  readFileSync(process.argv[2], "utf8"),
)) {
  const proof = coverage(site),
    record = outletCover(site, proof);
  assert.equal(proof.physical.excluded, true, id);
  assert.equal(record.centered.excluded, group !== "center", id);
  assert.equal(
    record.reserve.excluded,
    group === "allowance" || group === "short",
    id,
  );
  assert.equal(record.physical.excluded, group === "short", id);
  out.push({ id, record });
}
console.log(JSON.stringify(out));
