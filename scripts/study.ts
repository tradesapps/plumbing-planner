import { readFileSync } from "node:fs";
import { audit, record } from "../src/study/record";
import { sites } from "../src/study/site";
import { survey } from "../src/study/search";
const arg = process.argv[2] ?? "narrow";
if (Object.hasOwn(sites, arg)) {
  const s = survey(sites[arg as keyof typeof sites]);
  console.log(JSON.stringify(record(s, s.best!), null, 2));
} else
  console.log(
    JSON.stringify(audit(JSON.parse(readFileSync(arg, "utf8"))), null, 2),
  );
