// Pure command replay on an isolated session. No storage or UI dependency.
import { readFileSync } from "node:fs";
import { fresh, read, apply } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { parts } from "../src/reach/model";

function run(path: string) {
  const doc = JSON.parse(readFileSync(path, "utf8"));
  let state = doc.start ? read(JSON.stringify(doc.start)) : fresh();
  if (!Array.isArray(doc.commands)) throw Error("Expected a command list");
  for (const cmd of doc.commands) {
    if (cmd.type === "place" && cmd.change && typeof cmd.change === "object") {
      if (Object.keys(cmd.change).some((k) => !Object.hasOwn(state.pose, k)))
        throw Error("Unknown placement field");
      state = apply(state, cmd);
    } else if (
      cmd.type === "lock" &&
      parts.includes(cmd.part) &&
      cmd.state === "pin"
    ) {
      state = apply(state, cmd);
    } else if (
      cmd.type === "solve" &&
      Array.isArray(cmd.target) &&
      cmd.target.length === 6 &&
      cmd.target.every(Number.isFinite)
    ) {
      state = apply(state, { type: "solve", target: targetFrom(cmd.target) });
    } else throw Error("Replay accepts placement, pin and solve commands only");
  }
  return state;
}
try {
  console.log(JSON.stringify(run(process.argv[2]), null, 2));
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
