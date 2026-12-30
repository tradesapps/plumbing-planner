// Diagnostic only. Look for abutting hub faces on fixed lengths after
// ordinary discovery. A touch never enters the positive-clearance count.
import { readFileSync } from "node:fs";
import {
  directions,
  picture,
  stop,
  type Scheme,
  type Set3,
  type Branch,
} from "../src/triple/mixed";
import { instructions, reconstruct } from "../src/triple/check";
import type { Challenge } from "../src/triple/return-batch";
import { separation } from "../src/triple/interference";

const root = "tests/triple/returns/";
const rows = (name: string) =>
  readFileSync(root + name + ".ndjson", "utf8")
    .trim()
    .split("\n")
    .map((r) => JSON.parse(r));
const sites: Challenge[] = [..."ABC"].flatMap((name) =>
  JSON.parse(readFileSync(root + name + "-inputs.json", "utf8")),
);
const held = rows("held"),
  marks = rows("marks");
function touch(q: Challenge, turns: Set3, x: number, y: number) {
  const s: Scheme = { ...q.s, turns };
  const [a, b, c] = turns.map((v) => stop(v, s.source));
  const d = a + b + x,
    e = b + c + y;
  const axis = (p: number, t: number, l: number) =>
    l - Math.max(0.75, 1.5 - p) - Math.max(0.75, 1.5 - t);
  const gaps = [axis(a, b, x), axis(b, c, y)];
  if (Math.min(...gaps) < 0) return { state: "overlap", gaps };
  if (Math.min(...gaps) > 0) return { state: "open", gaps };
  const err = (k: Branch) => s.x + d * k.u.x + e * k.v.x - s.end.x;
  let prev: Branch[] = [];
  for (let t = -1800; t <= 1800; t++) {
    const current = directions(s, t / 10);
    for (const k of current) {
      const prior = prev.find((p) => p.sign === k.sign);
      if (!prior || err(prior) * err(k) > 0) continue;
      let lo = prior,
        hi = k;
      for (let j = 0; j < 54; j++) {
        const m = directions(s, (lo.roll + hi.roll) / 2).find(
          (p) => p.sign === k.sign,
        );
        if (!m) break;
        if (err(lo) * err(m) <= 0) hi = m;
        else lo = m;
      }
      const build = instructions(picture(s, hi, d, e));
      build.cuts[1] = x;
      build.cuts[2] = y;
      const r = reconstruct(s, build);
      if (!r.agrees) continue;
      const cx = r.centers[1].x;
      if (q.gate && (cx < q.gate.left || cx > q.gate.right)) continue;
      const sep = separation(r);
      if (Math.abs(sep.margin) > 1e-10) continue;
      return { state: "contact", gaps, build };
    }
    prev = current;
  }
  return { state: "open", gaps };
}
for (const [i, row] of held.entries()) {
  const { id, x, y } = marks[i];
  const site = sites.find((q) => q.id === id)!;
  if (row.id !== id) throw Error("Wrong cut pair");
  for (const check of row.checks) {
    if (check.verdict !== "open") continue;
    const turns: Set3 = check.turns;
    console.log(JSON.stringify({ id, turns, ...touch(site, turns, x, y) }));
  }
}
