import { endTurn, terminalParts, type Tie } from "./tie";
import { Vector3 as V } from "three";
import { direct, directPacket, directSite } from "./direct";
import { insert, shell, plumb } from "./riser";
import { inspectBore } from "../shower/opening";
type Base = ReturnType<typeof direct>;
export const od = 1.9;
const at = (p: V, d: V, t: number) => p.clone().addScaledVector(d, t);
const turn = (p: V) => new V(-p.z, 0, p.x);
const c = Math.SQRT1_2;
export type Hand = 1 | -1;
export function headerSite(data?: { job: Record<string, unknown> }) {
  const site = directSite(data);
  const { wall, bay } = site.low;
  if (!data) bay.studs.push(27.25, 43.25);
  const rules = data?.job.constraints as Record<string, unknown> | undefined;
  return {
    site,
    allow: !data || rules?.allowStudPenetrations === true,
    station: wall.stackZ,
  };
}
// At a fixed pitch and corner spacing each hand fixes the side step
// relative to the exit heading. Recover that heading from the target.
export function rollPair(
  origin: V,
  x: number,
  z: number,
  hand: Hand,
  spacing: number,
  tail?: { spacing: number; hand: Hand },
  pitch = 0.25,
) {
  const span = new V(x - origin.x, 0, z - origin.z);
  const L = span.length();
  if (!(pitch >= 0.25 && pitch <= 0.26)) throw Error("Check upper grade");
  const slope = Math.atan(pitch / 12),
    s = Math.sin(slope),
    k = Math.cos(slope);
  const forward = (c * (1 - s)) / k;
  const lateral = hand * Math.sqrt(0.5 - forward * forward);
  const rear = (tail?.hand ?? 1) * Math.abs(lateral);
  const extra = tail?.spacing ?? 0;
  const offset = spacing * lateral + extra * rear;
  if (
    ![L, spacing].every(Number.isFinite) ||
    !(spacing > 0 && L > Math.abs(offset) && Math.abs(hand) === 1)
  )
    throw Error("No forward heading at this spacing");
  const along = Math.sqrt(L * L - offset * offset);
  const d = span
    .clone()
    .multiplyScalar(along)
    .addScaledVector(turn(span), -offset)
    .divideScalar(L * L);
  const mid = d
    .clone()
    .multiplyScalar(forward)
    .addScaledVector(turn(d), lateral)
    .setY(c);
  const out = d.clone().multiplyScalar(k).setY(s);
  const reach = (along - (spacing + extra) * forward) / k;
  const branch = d
    .clone()
    .multiplyScalar(forward)
    .addScaledVector(turn(d), rear)
    .setY(c);
  const corner = at(origin, mid, spacing);
  return {
    corner,
    mid,
    out,
    reach,
    offset,
    branch,
    end: at(corner, out, reach),
  };
}
export function head(
  base: Base,
  z: number,
  hand: Hand,
  link = 1.5,
  diameter = 2.125,
  allowed = true,
  tie?: Tie,
  upperSource: Base["h"]["settings"]["source"] = base.h.settings.source,
  pitch = 0.25,
) {
  const { h, t } = base;
  const { bay, wall } = h.low;
  const { face, stackX: x } = wall;
  if (
    t.vertical < 2 * insert ||
    !base.pass ||
    !Number.isFinite(z) ||
    !(link >= 2 * insert && link <= 24 && diameter > 0 && diameter <= face)
  )
    throw Error("Check riser, link or opening");
  const start = t.end.clone(),
    a = upperSource === "print" ? 1.125 : 1.13;
  const first = at(start, plumb, a);
  const parts = tie ? terminalParts(upperSource, tie) : null;
  const {
    mid,
    out,
    corner,
    reach,
    end: third,
    offset,
    branch,
  } = rollPair(first, x, z, hand, link + 2 * a, parts ?? undefined, pitch);
  const fitting = parts ? endTurn(parts, h.low, third, out, branch) : null;
  const end = fitting?.stop ?? third;
  const leave = at(first, mid, a),
    enter = at(corner, mid, -a),
    seat = at(corner, out, a);
  const lip = at(seat, out, insert);
  const run = reach - a - (parts?.inlet ?? 0);
  if (
    run < (tie ? 2 * insert : insert) ||
    Math.abs(out.x) < 0.01 ||
    out.x * (x - start.x) <= 0
  )
    throw Error("No supported remaining run");
  const dir = Math.sign(out.x);
  const cols = [...bay.studs].sort((a, b) => dir * (a - b));
  const width = bay.studWidth;
  const depth = (p: V, r: number) => Math.min(p.z, face - p.z) - r;
  const post = (p: V, r: number) =>
    Math.min(...cols.map((n) => Math.abs(p.x - n) - width / 2 - r));
  const profile = [start, first, corner, seat, lip];
  const edge = Math.min(...profile.map((p) => depth(p, shell)));
  const planeClear = Math.min(
    ...cols.map(
      (n) =>
        Math.max(
          ...[1, -1].map((i) => Math.min(...profile.map((p) => i * (p.x - n)))),
        ) -
        width / 2 -
        shell,
    ),
  );
  const terminal = depth(end, 0.95 * Math.hypot(out.x, out.y));
  const wallGap = Math.min(
    depth(seat, 0.95 * Math.hypot(out.x, out.y)),
    terminal,
  );
  const deck = h.settings.deck;
  const hits = cols
    .filter((n) => dir * (n - start.x) > 0 && dir * (end.x - n) > 0)
    .map((n) => {
      const p = at(corner, out, (n - corner.x) / out.x);
      const swap = (v: V) => new V(v.y, v.x, v.z);
      const b = inspectBore(
        { id: "stud", diameterIn: diameter, center: swap(p) },
        width,
        swap(p),
        swap(out),
        od,
        0.125,
      );
      return {
        p,
        physical: b.physical,
        target: b.required,
        gap: b.radialGap,
        reserve: b.diameterMargin / 2,
        wood: depth(p, diameter / 2),
        height: p.y - deck,
      };
    });
  const farGap = post(end, 0.95);
  const issues: string[] = [];
  if (edge < -1e-9) issues.push("Bend outside wall");
  if (planeClear < -1e-9) issues.push("Bend reaches stud");
  if (fitting) {
    if (fitting.pipe < -1e-9) issues.push("Stack pipe outside wall");
    if (fitting.barrel < -1e-9) issues.push("Wye barrel outside wall");
    if (fitting.bend < -1e-9) issues.push("Branch bend outside wall");
    if (fitting.passStud < -1e-9) issues.push("Stack turn reaches stud");
  }
  if (farGap < -1e-9) issues.push("Terminal at stud");
  if (wallGap < -1e-9) issues.push("Pipe outside wall");
  if (hits.some((b) => b.wood < -1e-9)) issues.push("Opening breaks edge");
  if (hits.some((b) => b.gap < -1e-9)) issues.push("Pipe hits wood");
  if (hits.length && !allowed) issues.push("New holes disabled");
  const reserve = Math.min(...hits.map((b) => b.reserve));
  const status = issues.length
    ? "blocked"
    : reserve < -1e-9
      ? "allowance"
      : "conditional";
  return {
    base,
    upperSource,
    pitch,
    fitting,
    first,
    start,
    leave,
    enter,
    seat,
    corner,
    mid,
    out,
    end,
    offset,
    hand,
    link,
    run,
    diameter,
    hits,
    terminal,
    edge,
    studGap: planeClear,
    wallGap,
    farGap,
    issues,
    reserve,
    status,
    allowed,
  };
}
export type Head = ReturnType<typeof head>;
export function headPacket(q: Head) {
  if (q.status === "blocked") throw Error("Upper route blocked");
  return {
    ...directPacket(q.base),
    scope: q.fitting
      ? "Trial downward 601 branch into 2 inch vertical barrel. Stud openings proposed. Check framing, molded profiles, connections, height and vent use. All lower assumptions remain."
      : "Proposed square stud openings. Geometric extension to a plan coordinate only. No stack fitting, structural permission, flood rim or vent approval. All lower assumptions remain.",
    upper: {
      source: q.upperSource,
      ...(q.pitch === 0.25 ? {} : { pitch: q.pitch }),
      fixed: [q.base.t.seat, q.start],
      hand: q.hand,
      link: q.link,
      run: q.run,
      station: q.fitting?.join ?? q.end,
      ...(q.fitting ? { tie: q.fitting } : {}),
      diameter: q.diameter,
      status: q.status,
      holes: q.hits,
    },
  };
}
