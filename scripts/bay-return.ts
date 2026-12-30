import fs from "node:fs";
import {
  assemble,
  probeReturn,
  recenter,
  type Side,
} from "../src/pass/bay-return";
import { demo, receiverFromJob, type Receiver } from "../src/pass/receiver";
import type { Dimensions } from "../src/pass/fall-budget";

function discover(r: Receiver, source: Dimensions) {
  return ([-1, 1] as Side[]).map((side) => probeReturn(r, side, source));
}
const arg = process.argv[2];
if (arg === "--controls") {
  const entries = JSON.parse(fs.readFileSync(0, "utf8"));
  let hit = 0,
    known = 0,
    max = 0;
  const proofs = [];
  const missed: number[] = [];
  for (const [i, { site, source, hidden }] of entries.entries()) {
    const results = discover(site, source);
    const candidate = results.find((q) => q.plan)?.plan;
    if (candidate)
      proofs.push({
        site,
        source,
        side: candidate.side,
        station: candidate.station,
        lengths: Object.values(candidate.pipes).map((q) => q.length),
        inlet: candidate.pipes.feed.a,
      });
    if (results.some((p) => p.plan)) hit++;
    const match = results.find((q) => q.k.side === hidden.side)!;
    const band = match.window;
    const t = match.stations(hidden.cut);
    if (
      match.plan &&
      band &&
      band.lo <= hidden.cut &&
      band.hi >= hidden.cut &&
      t.lo <= hidden.station &&
      t.hi >= hidden.station
    ) {
      const p = assemble(site, match.k, hidden.cut, hidden.station);
      max = Math.max(max, Math.abs(p.depth - hidden.depth), p.residual);
      if (p.accepted) {
        known++;
        continue;
      }
    }
    missed.push(i);
  }
  if (process.argv.includes("--replay")) console.log(JSON.stringify(proofs));
  else console.log({ count: entries.length, hit, known, max, missed });
} else {
  const r = arg
    ? receiverFromJob(JSON.parse(fs.readFileSync(arg, "utf8")))
    : demo();
  const rows = [];
  for (const source of ["print", "table"] as const)
    for (const q of discover(r, source)) {
      const p = assemble(r, q.k, 2, 24);
      const shifted = recenter(r, p);
      const next = probeReturn(shifted, q.k.side, source);
      const revived = assemble(shifted, q.k, 2, 24);
      rows.push({
        source,
        side: q.k.side,
        reason: q.why,
        firstGap: p.hub,
        entered: q.window,
        heights: p.rows,
        shifted: next.window,
        accepted: revived.accepted,
      });
    }
  console.log(JSON.stringify(rows, null, 2));
}
