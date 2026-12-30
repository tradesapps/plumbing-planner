import { measurements, reading } from "../src/pass/reading";
import { direct } from "../src/pass/direct";
import { headerSite } from "../src/pass/head";
import { fixedPacket, template } from "../src/pass/fixed-posts";
const seed = template(direct(headerSite().site, "inclined", "table", 1, 2.625));
const rows = [];
for (const m of measurements)
  for (const full of [false, true])
    for (const radius of [1 / 128, 1 / 64, 1 / 32, 1 / 16, 1 / 8]) {
      const r = reading(m, full, radius);
      rows.push({
        ...m,
        full,
        radius,
        status: r.status,
        packet: r.example ? fixedPacket(r.example) : null,
        noCut: r.robust.status === "excluded",
        failedAt: r.failure?.error,
      });
    }
console.log(
  JSON.stringify({ seed: seed.start, holes: seed.hits.map((q) => q.p), rows }),
);
