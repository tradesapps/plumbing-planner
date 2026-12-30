// Recheck the two short connectors at tape marks. Keep the placement window
// even when changing elbows. Never relax a socket, axis or endpoint.
import { readFileSync } from "node:fs";
import { ordersFor } from "../src/triple/overshoot";
import { recut } from "../src/triple/tape";
import { reconstruct, type Build } from "../src/triple/check";
import { type Challenge } from "../src/triple/return-batch";
import type { Set3 } from "../src/triple/mixed";

const root = "tests/triple/returns/";
const mark = (v: number) => Math.round(v * 16) / 16;
function marks(v: number) {
  return Array.from(
    new Set([mark(v), Math.floor(v * 16) / 16, Math.ceil(v * 16) / 16]),
  );
}
function inspect(q: Challenge, b: Build) {
  const { s, gate } = q;
  const [, l, m] = b.cuts;
  const x = mark(l),
    y = mark(m);
  const adjusted = reconstruct(s, {
    cuts: [b.cuts[0], x, y, b.cuts[3]],
    rolls: b.rolls,
  });
  function fit(turns: Set3, first: number, second: number) {
    const poses = recut({ ...s, turns }, first, second);
    const hit = poses.plans.find((p) => {
      const cx = p.check.centers[1].x;
      return !gate || (gate.left <= cx && cx <= gate.right);
    });
    return hit ? { turns, build: hit.build } : null;
  }
  const same = fit(s.turns, x, y);
  let other = null;
  if (!same)
    for (const turns of ordersFor("all")) {
      if (turns.every((n, i) => n === s.turns[i])) continue;
      other = fit(turns, x, y);
      if (other) break;
    }
  let adjacent = null;
  if (!same) {
    outside: for (const a of marks(l))
      for (const d of marks(m)) {
        if (a === x && d === y) continue;
        adjacent = fit(s.turns, a, d);
        if (adjacent) break outside;
      }
  }
  return { id: q.id, x, y, error: adjusted.error, same, other, adjacent };
}
for (const name of "ABC") {
  const cases: Challenge[] = JSON.parse(
    readFileSync(root + name + "-inputs.json", "utf8"),
  );
  const rows = readFileSync(root + name + "-guided.ndjson", "utf8")
    .trim()
    .split("\n")
    .map((r) => JSON.parse(r));
  for (const [i, q] of cases.entries()) {
    if (q.id !== rows[i].id) throw Error("Case mismatch");
    const b = rows[i].trials[0].build;
    if (b) console.log(JSON.stringify(inspect(q, b)));
  }
}
