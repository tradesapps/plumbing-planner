import { directions, seat, type GradeChoice } from "./pitch";
import { PIPE_OD } from "../data/fittings";
import { inspectBore } from "../shower/opening";
import { Vector3 as V } from "three";
import { type Receiver } from "./receiver";
import { type Start } from "./ends";
import { type Dimensions, parts } from "./fall-budget";

const at = (a: V, u: V, d: number) => a.clone().addScaledVector(u, d);
const gap = 0.25;
// Both 45° joints receive grade on the actual axes. Their horizontal
// angle differs slightly from 45°. Keep all turns and the link beyond
// the joist ends, using a rounded envelope for the elbows and wye.
export function farTurn(
  r: Receiver,
  start: Start,
  source: Dimensions,
  station?: number,
  choice?: GradeChoice,
) {
  const { section: p, main: m } = r;
  const g = p.grade / 12;
  if (!(
    g > 0 &&
    g <= 1 / 12 &&
    start.depth >= 0 &&
    start.reach >= 0 &&
    Number.isFinite(start.z) &&
    Number.isFinite(station ?? 0)
  ))
    throw Error("Check bypass inputs");
  const angles = directions(r, choice);
  const { v, u, c, s, sf, cf, b, bx, bz, sd } = angles;
  const dx = m.x - p.extent.shower;
  const gf = sf / cf;
  const L = Math.abs(dx) / bx;
  const C = parts(source).wyeC;
  const A = 5,
    B = source === "print" ? 13 / 16 : 0.88;
  const advance = (m.z - start.z) * m.sign;
  const begin = new V(m.x, -m.depth, m.z);
  const end = at(begin, v, m.length / c);
  const edge = m.sign === 1 ? r.extent : 0;
  const remaining = (edge - m.z) * m.sign;
  const envelope321 = 2.25 + 1.5;
  const envelope601 = A - B + 1.5 + 2.25;
  const lower = Math.max(
    (A - B + 1.5) * c,
    (start.depth + 3 * sf + L * sd - m.depth) / g,
    remaining + L * bz + envelope321 + gap,
    remaining + envelope601 + gap,
    (envelope321 + gap - m.depth + L * sd) / g,
    (2.25 + gap + (A - B + 1.5) * s - m.depth) / g,
  );
  const upper = m.length - c * (B + 1.5);
  const t = station ?? (lower + upper) / 2;
  const targetDepth = m.depth + g * t - L * sd - gf * (advance + t - L * bz);
  const delta = (start.depth - targetDepth) / gf;
  const inlet = new V(p.extent.shower, -start.depth, start.z + m.sign * delta);
  const feedLength = (advance + t - L * bz - delta) / cf;
  const turn = at(inlet, u, feedLength);
  const join = at(turn, b, L);
  const target = at(begin, v, t / c);
  const residual = join.distanceTo(target);
  const pipe = (a: V, b: V) => ({ a, b, length: a.distanceTo(b) });
  const pipes = {
    feed: pipe(inlet, at(turn, u, -1.5)),
    diagonal: pipe(at(turn, b, 1.5), at(join, b, -C)),
    upstream: pipe(begin, at(join, v, B - A)),
    downstream: pipe(at(join, v, B), end),
  };
  const closest = (x: number) =>
    Math.min(...p.gates.map((h) => Math.abs(h.x - x))) - p.width / 2;
  const radial = Math.min(closest(inlet.x) - 1.1875, closest(m.x) - 1.75);
  const endGap = Math.min(
    (turn.z - edge) * m.sign - envelope321,
    (join.z - edge) * m.sign - envelope601,
  );
  // A conservative check against the top plane. No ceiling or obstacle
  // is assumed under or beyond the shown framing.
  const top = Math.min(
    start.depth - 1.1875,
    m.depth - 1.75,
    -turn.y - envelope321,
    -join.y - (A - B + 1.5) * s - 2.25,
    -turn.y - 1.5,
  );
  const lengths = Math.min(
    feedLength - 3,
    L - C - 3,
    t / c - A + B - 1.5,
    (m.length - t) / c - B - 1.5,
  );
  const shift = Math.abs(delta);
  const reach = start.reach - shift;
  const stationOK = lower <= upper && t >= lower - 1e-9 && t <= upper + 1e-9;
  const terminalError = Math.max(
    Math.abs(b.dot(u) - Math.SQRT1_2),
    Math.abs(b.dot(v) - Math.SQRT1_2),
    residual,
  );
  const mainSpacing = Math.abs(dx) - 1.1875 - 1.75;
  const valid =
    reach >= -1e-9 &&
    stationOK &&
    lengths >= -1e-9 &&
    terminalError < 1e-8 &&
    Math.min(radial, top, mainSpacing, endGap) >= gap - 1e-9;
  return {
    source,
    start,
    lower,
    upper,
    t,
    turn,
    join,
    target,
    inlet,
    delta,
    reach,
    edge,
    top,
    endGap,
    radial,
    stationOK,
    lengths,
    valid,
    terminalError,
    pipes,
    feedLength,
    L,
    ...angles,
    interval: [targetDepth - gf * start.reach, targetDepth + gf * start.reach],
    direction: m.sign === 1 ? "far" : "near",
    pastEnd: (join.z - edge) * m.sign,
    farthest: (join.z - edge) * m.sign + (B + 1.5) * c,
    mainPast: (end.z - edge) * m.sign,
  };
}

// Attach a nominal 706X with a square inlet/outlet. This interface is
// explicitly tilted with the graded outlet and cannot match a fixed
// plumb drain. The deck opening is a modeled input, not a measurement.
export function withTrap(
  r: Receiver,
  source: Dimensions,
  deck = 0.75,
  hole = 2.5,
  station?: number,
  choice?: GradeChoice,
) {
  if (!(deck > 0 && hole > 0 && r.fixtureZ !== undefined))
    throw Error("Supply shower position and deck dimensions");

  const base = { z: r.fixtureZ, depth: 0, reach: 0 };
  const reference = farTurn(r, base, source, station, choice);
  const { sf: s, cf: c, u: v } = reference;
  const shower = new V(r.section.extent.shower, deck, r.fixtureZ);
  const k = new V(0, -c, -s * r.main.sign);
  const reach = source === "print" ? 6 + 19 / 32 : 6.81;
  const length = (deck + reference.interval[0]) * c;
  const corner = at(shower, k, length);
  const inletStop = at(corner, k, 2.5);
  const shoulder = at(corner, v, reach);
  // Carry the actual shoulder position into the continuous feed check.
  const start = { z: shoulder.z, depth: Math.max(0, -shoulder.y), reach: 0 };
  const q = farTurn(r, start, source, station ?? reference.t, choice);
  const tilt = (Math.atan2(s, c) * 180) / Math.PI;
  const aperture = inspectBore(
    {
      id: "outlet",
      center: { x: shower.x, y: deck / 2, z: shower.z },
      diameterIn: hole,
    },
    deck,
    shower,
    k,
    PIPE_OD[2],
    0.125,
  );
  const drop = length + 2.5;
  const feed = q.pipes.feed.length;
  const residual = Math.max(
    shoulder.distanceTo(q.inlet),
    Math.abs(v.dot(k)),
    q.terminalError,
  );
  const axial =
    q.valid &&
    feed >= 1.5 &&
    drop >= 0.75 &&
    residual < 1e-8 &&
    aperture.radialGap >= 0;
  return {
    axial,
    shower,
    k,
    source,
    inletStop,
    corner,
    shoulder,
    start,
    q,
    drop,
    feed,
    residual,
    tilt,
    aperture,
    deck,
  };
}

export type Trial = ReturnType<typeof withTrap>;
export type Obstacle = "unknown" | "header" | "plumb";
export function evaluate(
  r: Receiver,
  source: Dimensions,
  stationFraction: number,
  obstacle: Obstacle,
  deck = 0.75,
  hole = 2.5,
  choice?: GradeChoice,
  required = 0,
) {
  if (!(
    stationFraction >= 0 &&
    stationFraction <= 1 &&
    r.fixtureZ !== undefined &&
    r.fixtureZ > 0 &&
    r.fixtureZ < r.extent
  ))
    throw Error("Need the shower between the joist ends");
  const ref = withTrap(r, source, deck, hole, undefined, choice);
  const { lower, upper, edge } = ref.q;
  const t = lower + (upper - lower) * stationFraction;
  const trial = withTrap(r, source, deck, hole, t, choice);
  const { q, axial, aperture } = trial;
  const { feed } = q.pipes;
  // A hypothetical solid header across the feed bay, flush with the
  // downstream ends. Test the straight pipe between socket faces.
  const along = (z: number) => ((z - feed.a.z) * r.main.sign) / q.cf;
  const near = along(edge - 1.5 * r.main.sign);
  const far = along(edge);
  const yAt = (u: number) => -(feed.a.y - u * q.sf);
  const nearFace = Math.max(0.75, near);
  const farFace = Math.min(feed.length - 0.75, far);
  const hit =
    nearFace <= farFace &&
    yAt(nearFace) <= r.section.joistDepth &&
    yAt(farFace) >= 0;
  const header = { near, far, hit, depth: yAt(far) };
  const body = seat(r, source, trial.corner, q.cf, q.sf, required);
  const state =
    lower > upper
      ? "short"
      : aperture.radialGap < 0
        ? "deck"
        : !axial
          ? "geometry"
          : obstacle === "plumb"
            ? "plumb"
            : obstacle === "header"
              ? hit
                ? "hit"
                : "unknown"
              : !q.meetsGrade
                ? "grade"
                : body.state !== "within"
                  ? "seat"
                  : aperture.diameterMargin < 0
                    ? "allowance"
                    : "conditional";
  return {
    site: r,
    trial,
    choice,
    body,
    state,
    header,
    obstacle,
    exportable:
      state === "allowance" || state === "conditional" || state === "seat",
    minBeyond: lower + (r.main.z - edge) * r.main.sign,
    maxBeyond: upper + (r.main.z - edge) * r.main.sign,
  } as const;
}
export type EndStudy = ReturnType<typeof evaluate>;
export function exportStudy(s: EndStudy) {
  if (!s.exportable) throw Error("No supported centerline for replay");
  const { q, deck, drop, source, aperture } = s.trial;
  return {
    scope:
      "Nominal tilted inlet. Requires open space beyond framing. Centerline replay only. Check the separate trap screen before considering any layout. Vent, installation, actual body and pitch and permissions unknown.",
    site: s.site,
    grades: { feed: q.feedGrade, diagonal: q.diag },
    trapScreen: s.body,
    source,
    station: q.t,
    deck,
    hole: aperture.bore.diameterIn,
    diameterMargin: aperture.diameterMargin,
    lengths: [
      drop,
      q.pipes.feed.length,
      q.pipes.diagonal.length,
      q.pipes.upstream.length,
      q.pipes.downstream.length,
    ],
  };
}
