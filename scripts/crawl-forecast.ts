import { readFileSync } from "node:fs";
import { crawl, type Crawl } from "../src/forecast/crawl";

// Arbitrary clocking control. Keep site data in separate local files.
const sample: Crawl = {
  phase: 0,
  joistBottom: -12,
  kitchen: { wall: { x: 8, z: 60 }, trap: { x: -2, z: 60 }, height: 16 },
  shower: { x: 40, z: 28 },
  closet: { x: 72, z: 12 },
  vanity: { wall: { x: 72, z: 88 }, trap: { x: 72, z: 78 }, height: 20 },
};
const job: Crawl = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], "utf8"))
  : sample;
console.log(JSON.stringify(crawl(job), null, 2));
