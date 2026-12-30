import { Vector3 as V } from "three";
import { head, headPacket, od, type Head } from "./head";
import { outerRadius } from "../shower/opening";

export const startMark = 1.53125,
  startLink = 4.625;
const shank = { part: "323", hand: -1, cut: 0 } as const;
export function template(base: Head["base"]) {
  const q = head(base, startMark, -1, startLink, 2.125, true, shank);
  if (q.status !== "conditional" || q.hits.length !== 3)
    throw Error("Requires the three-stud example");
  return q;
}
// Radius demanded by the tilted pipe on both faces of one square bore.
// Along its thickness the center varies affinely. Convexity of the
// maximum radius implies the worst face controls the whole opening.
export function faces(
  origin: V,
  out: V,
  center: V,
  width: number,
  diameter: number,
  extraDiameter = 0.125,
) {
  if (Math.abs(out.x) < 1e-8 || Math.abs(out.length() - 1) > 1e-8)
    throw Error("Check pipe axis");
  const v = new V(0, out.y, out.z);
  const u = v.length() ? v.normalize() : new V(0, 1, 0);
  const w = new V(0, -u.z, u.y);
  const d = Math.sign(out.x);
  return ([-1, 1] as const).map((sign) => {
    const x = center.x + (sign * d * width) / 2;
    const p = origin.clone().addScaledVector(out, (x - origin.x) / out.x);
    const error = p.clone().sub(center);
    const radius = (r: number) =>
      outerRadius(error.dot(u), error.dot(w), r / Math.abs(out.x), r);
    return {
      side: sign === -1 ? "entry" : "exit",
      center: center.clone().setX(x),
      p,
      gap: diameter / 2 - radius(od / 2),
      reserve: diameter / 2 - radius((od + extraDiameter) / 2),
    };
  });
}
export function fixedPosts(
  seed: Head,
  shift: number,
  cut = startLink,
  lastError = 0,
  pitch = 0.25,
) {
  const depth = startMark + shift;
  const q = head(
    seed.base,
    depth,
    -1,
    cut,
    seed.diameter,
    true,
    shank,
    undefined,
    pitch,
  );
  const n = seed.hits.length;
  if (
    q.hits.length !== n ||
    !q.start.equals(seed.start) ||
    !q.base.t.seat.equals(seed.base.t.seat)
  )
    throw Error("Wrong rising pipe or stud count");
  const posts = seed.hits.map((hole, i) => {
    const center = hole.p.clone();
    if (i === n - 1) center.z += lastError;
    if (Math.abs(center.x - q.hits[i].p.x) > 1e-7) throw Error("Stud changed");
    const pair = faces(
      q.seat,
      q.out,
      center,
      seed.base.h.low.bay.studWidth,
      seed.diameter,
    );
    const gap = Math.min(...pair.map((p) => p.gap)),
      reserve = Math.min(...pair.map((p) => p.reserve));
    const wood =
      Math.min(center.z, seed.base.h.low.wall.face - center.z) -
      seed.diameter / 2;
    return {
      ...hole,
      p: center,
      wood,
      gap,
      reserve,
      physical: seed.diameter - 2 * gap,
      target: seed.diameter - 2 * reserve,
      pair,
    };
  });
  const sides = posts.flatMap((p, i) => p.pair.map((h) => ({ ...h, i })));
  const pick = (k: "gap" | "reserve") =>
    sides.reduce((a, b) => (a[k] <= b[k] ? a : b));
  const physical = pick("gap"),
    extra = pick("reserve");
  const issues = q.issues.filter(
    (x) => x !== "Opening breaks edge" && x !== "Pipe hits wood",
  );
  if (posts.some((h) => h.wood < 0)) issues.push("Opening breaks edge");
  if (physical.gap < -1e-9) issues.push("Pipe hits wood");
  const status = issues.length
    ? "blocked"
    : extra.reserve < -1e-9
      ? "allowance"
      : "conditional";
  const fixed: Head = {
    ...q,
    hits: posts,
    issues,
    status,
    reserve: extra.reserve,
  };
  return { fixed, fresh: q, posts, physical, extra, shift, lastError, cut };
}
export function fixedPacket(a: ReturnType<typeof fixedPosts>) {
  const data = headPacket(a.fixed);
  return {
    ...data,
    scope:
      "Three preselected square holes. Both riser endpoints held. Modeled stack center and branch free in elevation. Unverified bent sections, stud permissions and vent use.",
    fixedPosts: {
      originalDepth: startMark,
      originalCut: startLink,
      shift: a.shift,
      lastError: a.lastError,
    },
  };
}
// A finite comparison of the same assembly. Pick the best physical
// support before comparing margins. Never call this a global optimum.
export function tapeRows(seed: Head, shift: number, error: number) {
  return Array.from({ length: 9 }, (_, i) =>
    fixedPosts(seed, shift, startLink + (i - 4) / 16, error),
  );
}
