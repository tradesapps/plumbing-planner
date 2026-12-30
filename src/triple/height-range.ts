import { type Challenge } from "./return-batch";
import { stop, type Bend } from "./mixed";
import { referenceFit } from "./reference-fit";
import { fourth } from "./four-return";
import { shoulder } from "./shoulder";
import { ordersFor } from "./overshoot";
import { replayChain } from "./street";
import { depthFloor } from "./depth-floor";

export type HeightPlan = {
  s: { turns: Bend[]; source: string; end: { y: number } };
  build: { rolls: number[]; cuts: number[] };
};
export const uncertainty = 1 / 16;
const gap = 0.25;
function shifted(q: Challenge, rise: number): Challenge {
  return {
    ...q,
    s: { ...q.s, source: "family", end: { ...q.s.end, y: q.s.end.y + rise } },
  };
}

// Replay from the frozen terminals. Translate the lower assembly, trimming
// only its first pipe. Converting table to print changes adjacent cuts.
export function measure(
  q: Challenge,
  plan: HeightPlan,
  rise: number,
  source: "print" | "family",
  heldDrop?: number,
  exposure = gap,
) {
  if (
    !(exposure >= 0 && exposure <= gap) ||
    !Number.isFinite(rise) ||
    Math.abs(rise) > uncertainty ||
    plan.s.source !== "family" ||
    q.s.x !== 36 ||
    q.s.startY !== 3.9375
  )
    throw Error("Check height trial");
  const { x, z, y, grade } = shifted(q, rise).s.end;
  const { turns } = plan.s;
  const parts = turns.map((angle) => ({
    angle,
    outlet: stop(angle, source),
    tip: 0,
  }));
  const adjustment = [
    plan.s.end.y - y,
    ...turns.map((t) => stop(t, "family") - stop(t, source)),
    0,
  ];
  const cuts = plan.build.cuts.map(
    (v, i) => v + adjustment[i] + adjustment[i + 1],
  );
  if (heldDrop !== undefined) {
    if (!Number.isFinite(heldDrop) || Math.abs(cuts[0] - heldDrop) > 1e-10)
      throw Error("Correction moved the held drop");
    cuts[0] = heldDrop;
  }
  const build = { rolls: [...plan.build.rolls], cuts };
  const check = replayChain(-y, build, parts, {
    left: 28.75,
    right: 43.25,
    bottom: -12,
    z,
    offsetX: x - 36,
    outletGrade: grade,
  });
  const center = check.centers[1].x;
  const exposed = Math.min(...cuts.slice(1, -1)) - 1.5;
  const ok =
    check.screened &&
    exposed >= exposure &&
    (!q.gate || (q.gate.left <= center && center <= q.gate.right));
  return {
    s: { ...q.s, source, end: { x, z, y, grade }, turns },
    build,
    ok,
    exposed,
    check,
  };
}
function verify(q: Challenge, p: HeightPlan) {
  const ends = (["print", "family"] as const).flatMap((source) =>
    [-uncertainty, uncertainty].map((d) => measure(q, p, d, source)),
  );
  return ends.every((e) => e.ok);
}
export function heightRange(q: Challenge) {
  const base = shifted(q, 0);
  const nominal = referenceFit(q, gap).p ?? fourth(base, gap).p;
  if (nominal && verify(q, nominal))
    return { status: "retained", nominal, p: nominal } as const;
  const high = shifted(q, uncertainty);
  if (depthFloor(high.s, gap).excluded)
    return { status: "depth", nominal, p: null } as const;
  const turns = nominal?.s.turns;
  const same = (v: Bend[]) => v.join() === turns?.join();
  const menu = ordersFor("all").sort(
    (a, b) => Number(same(b)) - Number(same(a)),
  );
  const tested = [];
  for (const order of menu) {
    const result = shoulder(
      { ...high, s: { ...high.s, turns: order } },
      4096,
      gap,
    );
    tested.push(result.status);
    if (result.p && verify(q, result.p))
      return {
        status: same(order) ? "repositioned" : "reordered",
        nominal,
        p: result.p,
      } as const;
  }
  const next = fourth(high, gap);
  if (next.p && verify(q, next.p))
    return { status: "fourth", nominal, p: next.p } as const;
  return {
    status: "open",
    nominal,
    p: null,
    triplesExcluded: tested.every((s) => s === "excluded"),
  } as const;
}
