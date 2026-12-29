import { readFileSync } from "node:fs";
import { jobFor } from "../src/shower/layout";
import { replay } from "../src/shower/replay";

const [deck, path, lock] = process.argv.slice(2);
if (
  !["original", "larger", "control", "wider"].includes(deck) ||
  !path ||
  (lock !== undefined && lock !== "plumb")
) {
  console.error(
    "Usage: vite-node scripts/shower.ts original|larger|control|wider file.json [plumb]",
  );
  process.exitCode = 2;
} else {
  try {
    const report = replay(
      jobFor(deck as Parameters<typeof jobFor>[0]),
      JSON.parse(readFileSync(path, "utf8")),
      lock === "plumb",
    );
    console.log(JSON.stringify({ deck, ...report }, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch (e) {
    console.error("Cannot replay:", e instanceof Error ? e.message : e);
    process.exitCode = 2;
  }
}
