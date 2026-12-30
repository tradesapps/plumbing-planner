import fs from "node:fs";
import { direct } from "../src/pass/direct";
import { headerSite, head, headPacket } from "../src/pass/head";
const { site, station, allow } = headerSite(
  process.argv[2]
    ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
    : undefined,
);
const rows = [];
for (const source of ["print", "table"] as const)
  for (const mount of ["inclined", "pitched"] as const) {
    const base = direct(site, mount, source, 1, 2.625);
    if (!base.pass) continue;
    for (const z of [station, 0, site.low.wall.face / 2].filter(
      (z, i, arr) => arr.indexOf(z) === i,
    ))
      for (const hand of [1, -1] as const)
        for (const link of [1.5, 2, 3, 6])
          for (const hole of [1.875, 2, 2.125]) {
            const q = head(base, z, hand, link, hole, allow);
            rows.push({
              asEntered: station === z,
              status: q.status,
              packet: q.status === "blocked" ? null : headPacket(q),
            });
          }
  }
for (const a of [true, false]) {
  const group = rows.filter((r) => r.asEntered === a);
  console.error(
    a ? "as entered" : "alternative",
    group.length,
    "cases",
    group.filter((g) => g.status === "conditional").length,
    "with allowance",
    group.filter((g) => g.status === "allowance").length,
    "physical only",
  );
}
console.log(JSON.stringify(rows.flatMap((r) => (r.packet ? [r.packet] : []))));
