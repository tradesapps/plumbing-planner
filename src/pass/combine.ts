import type { Vector3 as V } from "three";
import rows from "../stack/bim.json";
import { fixedPacket } from "./fixed-posts";
import {
  port,
  tandem,
  windows,
  type Held,
  type Positions,
  type Tandem,
} from "./tandem";
const w = rows["600"].row;
const at = (a: V, u: V, d: number) => a.clone().addScaledVector(u, d);
const cut = (a: V, b: V) => ({ a, b, length: a.distanceTo(b) });
// A still uses the selected 321 center. Its diagonal now ends at a
// 2-inch 600 in B. The mark "a" only locates the untrimmed 45° ray.
export function combine(p: Positions, hold: Held, keepFeed = false) {
  const start = tandem(p);
  if (hold === "a" || hold === "both")
    return { why: "A diagonal pinned", proposal: null };
  if (keepFeed) return { why: "B feed held in one piece", proposal: null };
  const { B } = start;
  const hi = B.t - (w.B + 2 * w.HL + 1.5) * B.c;
  const lo = windows.a[0];
  if (hi < lo)
    return { why: "No room before B’s elbow in this range", proposal: null };
  const a = p.a <= hi ? p.a : (lo + hi) / 2;
  const layout = a === p.a ? start : tandem({ a, b: p.b });
  const { A, crossing: join } = layout;
  const meet = at(B.turn, B.v, (a - B.t) / B.c);
  const diagonal = cut(A.pipes.diagonal.a, at(join, A.b, -w.C));
  const feed = cut(port, at(join, B.v, w.B - w.A));
  const link = cut(at(join, B.v, w.B), B.pipes.feed.b);
  const exposed = link.length - 2 * w.HL;
  const clearance =
    Math.min(A.turn.z - 4, join.z - (w.A - w.B + w.HL + 1.5 + 0.25)) -
    layout.row.fixed.base.h.r.extent;
  if (
    !layout.B.pipes.diagonal.a.equals(B.pipes.diagonal.a) ||
    !layout.B.pipes.diagonal.b.equals(B.pipes.diagonal.b) ||
    meet.distanceTo(join) > 1e-8 ||
    Math.abs(A.b.dot(B.v) - Math.SQRT1_2) > 1e-10 ||
    Math.min(diagonal.length, link.length, feed.length) < 2 * w.HL - 1e-9 ||
    clearance < -1e-9 ||
    Math.abs(feed.length + w.A + link.length - B.pipes.feed.length) > 1e-8 ||
    Math.abs(diagonal.length + 1.5 + w.C - A.turn.distanceTo(join)) > 1e-8
  )
    throw Error("Check the shared 2-inch branch");
  return {
    why: "",
    proposal: {
      layout,
      join,
      diagonal,
      feed,
      link,
      clearance,
      exposed,
      hold,
      original: p,
      lo,
      hi,
    },
  };
}
export type Combined = NonNullable<ReturnType<typeof combine>["proposal"]>;
export function combinedPacket(t: Combined) {
  const { layout, feed, link, diagonal, join, hold, original } = t;
  const { B, A } = layout;
  const { cuts, station, settings, ...anchor } = fixedPacket(layout.row);
  const { fraction, ...used } = settings;
  const branch = (q: Tandem["A"]) => ({
    turn: q.turn,
    join: q.join,
    diagonal: q.pipes.diagonal,
  });
  return {
    ...anchor,
    settings: used,
    scope:
      "Alternative fitting arrangement. Trial 2 inch 600 wye before B bend. Check capacity, vents, actual ports, framing and installation access. B inlet and shower riser fixed. Inclined shower and open ends assumed.",
    pins: { hold, original, initialB: tandem(original).B.pipes.diagonal },
    showerCuts: {
      drop: cuts[0],
      arm: cuts[1],
      tail: cuts[2],
      bridge: cuts[3],
      feed: cuts[4],
      diagonal: diagonal.length,
      vent: cuts[8],
    },
    combined: {
      a: { turn: A.turn, join, diagonal },
      b: { ...branch(B), feed, link },
      main: [B.pipes.upstream, B.pipes.downstream],
      exposed: t.exposed,
      clearance: t.clearance,
    },
  };
}
