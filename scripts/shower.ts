import { readFileSync } from "node:fs";
import { jobFor } from "../src/shower/layout";
import { replay } from "../src/shower/replay";

const [deck, path, ...options] = process.argv.slice(2);
if (
  !["original", "larger", "control", "wider"].includes(deck) ||
  !path ||
  options.some((o) => !["plumb", "table"].includes(o))
) {
  console.error(
    "Usage: vite-node scripts/shower.ts original|larger|control|wider file.json [plumb] [table]",
  );
  process.exitCode = 2;
} else {
  const reference = options.includes("table") ? "table" : "catalog";
  try {
    const report = replay(
      jobFor(deck as Parameters<typeof jobFor>[0]),
      JSON.parse(readFileSync(path, "utf8")),
      options.includes("plumb"),
      reference,
    );
    console.log(JSON.stringify({ deck, reference, ...report }, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch (e) {
    console.error("Cannot replay:", e instanceof Error ? e.message : e);
    process.exitCode = 2;
  }
}
