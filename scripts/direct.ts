import fs from "node:fs";
import { directSite, direct, directPacket } from "../src/pass/direct";
const site = directSite(
  process.argv[2]
    ? JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
    : undefined,
);
const rows = [];
for (const mode of ["square", "inclined", "pitched", "pair"] as const)
  for (const source of ["table", "print"] as const)
    for (const sign of [1, -1] as const)
      for (const opening of [2.375, 2.5, 2.625]) {
        const q = direct(site, mode, source, sign, opening);
        if (q.pass) rows.push(directPacket(q));
      }
console.error("48 arrangements", rows.length, "conditional");
console.log(JSON.stringify(rows));
