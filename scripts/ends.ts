import fs from "node:fs";
import { demo, receiverFromJob } from "../src/pass/receiver";
import { endTable, endTest } from "../src/pass/ends";
import { directions } from "../src/pass/pitch";
import { evaluate, exportStudy } from "../src/pass/bypass";
const arg = process.argv[2];
if (arg === "--controls") {
  let passed = 0;
  const miss = [];
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  for (const { r, depth, fixture, word, short } of JSON.parse(input)) {
    const q = endTest(r, { depth, z: fixture, reach: 0 }, word);
    if (q.excluded !== short) miss.push({ word, short, worst: q.worst });
    else passed++;
  }
  console.log({ passed, misses: miss.length, first: miss.slice(0, 3) });
  if (miss.length) process.exitCode = 1;
} else if (arg === "--replay" || arg === "--pitch") {
  const rows = [];
  const r = process.argv[3]
    ? receiverFromJob(JSON.parse(fs.readFileSync(process.argv[3], "utf8")))
    : demo();
  for (const source of ["print", "table"] as const)
    for (let i = 0; i <= 100; i++)
      if (arg === "--pitch") {
        for (const choice of [
          { vary: "diagonal", inPerFt: 0.5 },
          { vary: "feed", inPerFt: directions(r).threshold },
        ] as const) {
          const a = evaluate(r, source, i / 100, "unknown", 0.75, 2.5, choice);
          rows.push(exportStudy(a));
        }
      } else rows.push(exportStudy(evaluate(r, source, i / 100, "unknown")));
  console.log(JSON.stringify(rows));
} else {
  const site = arg
    ? receiverFromJob(JSON.parse(fs.readFileSync(arg, "utf8")))
    : demo();
  for (const depth of [2, 3, 4, 4.5]) {
    if (site.fixtureZ === undefined)
      throw Error("Expected shower plan coordinate");
    const start = { depth, z: site.fixtureZ, reach: 7.56 };
    const r = endTable(site, start);
    console.log({
      depth,
      open: r.open.map((a) => a.word),
      remaining: r.remaining,
      closed: r.closed,
    });
    if (depth === 2)
      for (const word of ["NNN", "FFF", "BNN", "NFF", "NNF", "BBB"])
        if (word.length === site.section.gates.length) {
          const a = endTest(site, start, word);
          console.log(
            word,
            a.full.length,
            a.depthCeiling,
            a.worst.from,
            a.worst.to,
            a.worst.shortage,
            a.full.plan,
          );
        }
  }
}
