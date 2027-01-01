import { readFileSync } from "node:fs";
import { forecast, proxy, fromSaved } from "../src/forecast/rooms";
const sites = [proxy];
if (process.argv[2])
  sites.unshift(fromSaved(JSON.parse(readFileSync(process.argv[2], "utf8"))));
console.log(
  JSON.stringify(
    sites.flatMap((site) =>
      (["swap", "side", "opposite"] as const).map((k) => forecast(site, k)),
    ),
  ),
);
