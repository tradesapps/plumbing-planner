import { direct } from "../src/pass/direct";
import { headerSite } from "../src/pass/head";
import { fixedPacket, tapeRows, template } from "../src/pass/fixed-posts";
const base = direct(headerSite().site, "inclined", "table", 1, 2.625),
  seed = template(base);
const rows = [];
for (let i = -3; i <= 3; i++)
  for (let j = -4; j <= 4; j++) {
    for (const q of tapeRows(seed, i / 64, j / 32)) {
      rows.push({
        shift: q.shift,
        last: q.lastError,
        cut: q.cut,
        fixed: q.fixed.status,
        fresh: q.fresh.status,
        packet: q.fixed.status !== "blocked" ? fixedPacket(q) : null,
        faces: q.posts.map((p) => p.pair),
        out: q.fixed.out,
        origin: q.fixed.seat,
      });
    }
  }
console.error(
  rows.length,
  "trials",
  rows.filter((r) => r.fixed === "conditional").length,
  "nominal",
  rows.filter((r) => r.fixed === "allowance").length,
  "allowance",
  rows.filter((r) => r.fixed === "blocked" && r.fresh === "conditional").length,
  "blocked despite fresh proposal",
);
console.log(JSON.stringify(rows));
