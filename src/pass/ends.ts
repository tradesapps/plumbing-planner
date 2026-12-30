import {
  add,
  sub,
  div,
  mul,
  real,
  unit,
  higher,
  square,
  sqrt,
} from "../bay/bounds";
import { PIPE_OD } from "../data/fittings";
import { shortest, type Portal } from "./rope";
import { type Receiver } from "./receiver";
export const modes = ["B", "N", "F", "U"] as const;
export type Exit = (typeof modes)[number];
export type Start = { z: number; depth: number; reach: number };
const as = (a: bigint) => Number(a) / Number(unit);
export const words = (
  n: number,
  letters: readonly Exit[] = modes,
): string[] => {
  if (!(n >= 0 && n <= 8 && Number.isInteger(n)))
    throw Error("Unsupported plane count");
  if (!n) return [""];
  const tail = words(n - 1, letters);
  return letters.flatMap((l) => tail.map((t) => l + t));
};
type Anchor = Portal & {
  low: number;
  high: number;
  pad: number;
  fixedZ: number;
  name: string;
};
export function endTest(r: Receiver, start: Start, word: string) {
  const { section: p, main: m } = r;
  if (!(
    Number.isFinite(start.z) &&
    start.depth >= 0 &&
    start.reach >= 0 &&
    word.length === p.gates.length &&
    [...word].every((c) => modes.includes(c as Exit))
  ))
    throw Error("Invalid crossing");
  const direction = Math.sign(m.x - p.extent.shower);
  const g = div(real(p.grade), real(12));
  const zEnd = add(real(m.z), real(m.sign * m.length));
  const end = m.z + m.sign * m.length;
  const depthEnd = add(real(m.depth), mul(real(m.length), g));
  const nodes: Anchor[] = [
    {
      x: p.extent.shower * direction,
      lo: start.z,
      hi: start.z,
      low: start.depth,
      high: Infinity,
      pad: start.reach,
      fixedZ: start.z,
      name: "Outlet",
    },
  ];
  let small = false;
  for (const [i, h] of p.gates.entries()) {
    const x = h.x * direction,
      letter = word[i];
    const base = {
      x,
      fixedZ: r.boresZ,
      name: "J" + h.index,
      pad: 0,
      low: 0,
      high: Infinity,
      lo: -Infinity,
      hi: Infinity,
    };
    if (letter === "B") {
      const a = div(sub(real(h.diameter), real(PIPE_OD[2])), real(2));
      if (a.hi < 0) small = true;
      const pad = as(higher(0n, a.hi));
      nodes.push({
        ...base,
        low: as(sub(real(h.depth), real(pad)).lo),
        high: as(add(real(h.depth), real(pad)).hi),
        pad,
        lo: as(sub(real(r.boresZ), real(pad)).lo),
        hi: as(add(real(r.boresZ), real(pad)).hi),
      });
    } else if (letter === "U") nodes.push({ ...base, low: p.joistDepth });
    else if (letter === "N") nodes.push({ ...base, hi: 0 });
    else nodes.push({ ...base, lo: r.extent });
  }
  nodes.push({
    x: m.x * direction,
    lo: end,
    hi: end,
    low: -Infinity,
    high: as(depthEnd.hi),
    fixedZ: end,
    pad: as(sqrt(square(sub(real(end), zEnd))).hi),
    name: "Main",
  });
  const direct = (i: number, j: number) => {
    const a = nodes[i],
      b = nodes[j];
    const window = nodes
      .slice(i, j + 1)
      .map((h, k) =>
        k === j - i || !k ? { x: h.x, lo: h.fixedZ, hi: h.fixedZ } : h,
      );
    const plan = shortest(window);
    // Virtual straight links from a source disk and bore center to the
    // true route cost at most their radii by the triangle inequality.
    const cost = sub(real(plan.minimum), add(real(a.pad), real(b.pad)));
    const req = mul(g, real(as(higher(0n, cost.lo))));
    const gap = sub(add(real(a.low), req), real(b.high));
    return {
      from: a.name,
      to: b.name,
      shortage: as(gap.lo),
      length: as(higher(0n, cost.lo)),
      plan: plan.lines.map((pt) => ({ ...pt, x: pt.x * direction })),
      tested: plan.length,
    };
  };
  const full = direct(0, nodes.length - 1);
  let worst = full;
  for (let i = 0; i < nodes.length - 1; i++) {
    if (word[i - 1] === "N" || word[i - 1] === "F") continue;
    for (let j = i + 1; j < nodes.length; j++) {
      if (!isFinite(nodes[j].high) || (i === 0 && j === nodes.length - 1))
        continue;
      if (word[i - 1] === "U") {
        // Any z at the underside is allowed. Charge no distance.
        const loss = as(sub(real(p.joistDepth), real(nodes[j].high)).lo);
        if (loss > worst.shortage)
          worst = {
            from: nodes[i].name,
            to: nodes[j].name,
            plan: [],
            length: 0,
            shortage: loss,
            tested: 0,
          };
        continue;
      }
      const pair = direct(i, j);
      if (pair.shortage > worst.shortage) worst = pair;
    }
  }
  return {
    word,
    full,
    worst,
    small,
    excluded: small || worst.shortage > 0,
    depthCeiling: as(sub(depthEnd, mul(g, real(full.length))).hi),
  };
}
export function endTable(r: Receiver, start: Start, budget = 1024) {
  const candidates = words(r.section.gates.length);
  if (!Number.isInteger(budget) || budget < 0)
    throw Error("Check the test limit");
  const results = candidates
    .slice(0, budget)
    .map((word) => endTest(r, start, word));
  const open = results.filter((q) => !q.excluded);
  const remaining = candidates.length - results.length;
  return {
    results,
    open,
    remaining,
    count: candidates.length,
    closed: remaining === 0 && open.length === 0,
  };
}
