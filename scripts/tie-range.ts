import fs from "node:fs";
import { headerSite, headPacket } from "../src/pass/head";
import { direct } from "../src/pass/direct";
import { tieRange } from "../src/pass/tie-range";
const data = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  : undefined;
const { site, station, allow } = headerSite(data);
if (!allow || (data && Number(data.job.ventSize) !== 2))
  throw Error("Requires trial stud holes and 2 inch stack");
const base = direct(site, "inclined", "table", 1, 2.625);
const rows = [];
for (const depth of [
  [station, station],
  [1.5, site.low.wall.face - 1.5],
] as [number, number][])
  for (const source of ["table", "print"] as const)
    for (const part of ["321", "323"] as const)
      for (const minimum of [1.374, 1.5])
        for (const reserve of [0, 1 / 32, 1 / 16]) {
          const request = { source, part, minimum, reserve, depth };
          const { witness, ...result } = tieRange(base, request);
          rows.push({
            request,
            ...result,
            packet: witness ? headPacket(witness) : null,
          });
        }
for (const status of ["witness", "excluded", "unresolved"])
  console.error(status, rows.filter((r) => r.status === status).length);
console.log(JSON.stringify(rows));
