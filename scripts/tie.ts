import fs from "node:fs";
import { direct } from "../src/pass/direct";
import { head, headPacket, headerSite } from "../src/pass/head";
const input = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : undefined;
if (input && Number(input.job.ventSize) !== 2)
  throw Error("Only 2 inch barrel supported");
const { site, station, allow } = headerSite(input);
const rows = [];
for (const z of [
  ...new Set([station, site.low.wall.face / 2, 1.515625, 1.984375]),
]) {
  for (const part of ["321", "323"] as const) {
    const counts = { conditional: 0, allowance: 0, blocked: 0 };
    for (const source of ["table", "print"] as const) {
      const base = direct(site, "inclined", source, 1, 2.625);
      if (!base.pass) continue;
      for (const link of [1.5, 2, 3, 6])
        for (const hand of [-1, 1] as const)
          for (const sign of [-1, 1] as const)
            for (const diameter of [2, 2.125]) {
              const q = head(base, z, sign, link, diameter, allow, {
                hand,
                part,
                cut: 1.5,
              });
              counts[q.status]++;
              if (q.status !== "blocked") rows.push(headPacket(q));
            }
    }
    console.error(
      z === station
        ? "as entered"
        : z === site.low.wall.face / 2
          ? "center"
          : z < site.low.wall.face / 2
            ? "near"
            : "far",
      part,
      counts,
    );
  }
}
console.log(JSON.stringify(rows));
