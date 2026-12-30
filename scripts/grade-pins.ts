import { readFileSync } from "node:fs";
import { locked, lockedPacket, type Setup } from "../src/pass/locked";
const initial = locked({ locks: {}, depth: 1.625, between: false });
for (const line of readFileSync("tests/pass/pins/frozen.ndjson", "utf-8")
  .trim()
  .split("\n")) {
  const { request } = JSON.parse(line);
  const { depth, drop } = request;
  const fixed = initial.full.find((r) => r.index === drop)!.pins.drop;
  const s: Setup = {
    depth,
    locks: { drop: fixed },
    between: false,
    pitch: 0.26,
  };
  const result = locked(s);
  const choice = result.options.find(
    (r) => r.turn === "rolled" && r.cut === 4.59375,
  );
  console.log(
    JSON.stringify({
      request,
      coverage: result.coverage,
      found: choice?.status,
      packet: choice?.status === "pass" ? lockedPacket(s, choice.id) : null,
    }),
  );
}
