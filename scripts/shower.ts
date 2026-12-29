import { readFileSync } from "node:fs";
import { jobFor, type Trial } from "../src/shower/layout";
import { replay } from "../src/shower/replay";

const [deck, path] = process.argv.slice(2);
if (!["original", "larger", "control"].includes(deck) || !path) {
  console.error(
    "Usage: vite-node scripts/shower.ts original|larger|control file.json",
  );
  process.exitCode = 2;
} else {
  try {
    const report = replay(
      jobFor(deck as Trial),
      JSON.parse(readFileSync(path, "utf8")),
    );
    console.log(JSON.stringify({ deck, ...report }, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch (e) {
    console.error("Cannot replay:", e instanceof Error ? e.message : e);
    process.exitCode = 2;
  }
}
