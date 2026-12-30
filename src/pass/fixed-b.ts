import { ventSite } from "./vent-choice";
import { crossingRecord, type CrossingB } from "./cross-b";
import { wallPacket } from "./drop-b";

type Wall = ReturnType<typeof ventSite>;
const depth = 1.573,
  gluedFor = 4.58203125;

// At the stack plan point the two diagonal contributions have the same
// hand. Their total center distance U includes the last 323 and wye.
// Solve for U using the total rise. Only the intervening run changes grade.
export function cutForHeight(w: Wall, y: number, pitch: number) {
  const rise = pitch / 12;
  const a = w.base.row.fixed.start;
  const span = Math.hypot(36 - a.x, 1.53125 - a.z);
  const c = Math.SQRT1_2,
    f = c * (Math.hypot(1, rise) - rise),
    b2 = 0.5 - f * f;
  function level(cut: number) {
    const u = cut + 2.26 + 5.32;
    return (
      a.y + 1.13 + c * u + (Math.sqrt(span * span - u * u * b2) - u * f) * rise
    );
  }
  let lo = 4.375,
    hi = 4.875;
  const maxU = hi + 2.26 + 5.32;
  // The most negative derivative contribution occurs at maximum U.
  if (!(
    c - (f + (b2 * maxU) / Math.sqrt(span * span - maxU * maxU * b2)) * rise >
      0.68 &&
    y >= level(lo) &&
    y <= level(hi)
  ))
    throw Error("Outside the monotone height control");
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (level(m) < y) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

// Keep the installed cuts, corners, axes and all ten stops. Recalculate
// the contact along the fixed middle upright. The vent height change
// across this bay is affine so its extrema are at the edges.
function existing(pin: CrossingB, loose: CrossingB) {
  const { bay } = loose;
  const { a, b } = pin.pipes[2];
  const k = bay.u.z / bay.u.x;
  const foot = (a.x + k * (a.z - bay.a.z + k * bay.a.x)) / (1 + k * k);
  const near = bay.at(foot);
  const clearance = Math.hypot(a.x - near.x, a.z - near.z) - 2.1375;
  const drift = Math.max(
    ...[bay.left, bay.right].map((x) =>
      Math.abs(bay.at(x).y - pin.bay.at(x).y),
    ),
  );
  const otherGap = pin.otherGap - drift;
  if (!(
    pin.pass &&
    a.x === b.x &&
    a.z === b.z &&
    foot > bay.left &&
    foot < bay.right &&
    near.y > a.y &&
    near.y < b.y &&
    otherGap > 0
  ))
    throw Error("Check finite vent and fixed offset");
  return {
    ...pin,
    bay,
    ventPoint: loose.ventPoint,
    clearance,
    otherGap,
    limit: undefined,
    pass: clearance >= 0,
  };
}
export function branchStudy(grade = 0.25) {
  const site = ventSite(depth);
  const datum = site.base.row.fixed.fitting!.join.y;
  const original = site.trial(gluedFor, 0);
  if (original.status !== "conditional")
    throw Error("Initial joint choice did not fit");
  function at(shift: number, held: boolean, pitch = grade) {
    if (!(Math.abs(shift) <= 1 / 8)) throw Error("Check stack height");
    const cut = cutForHeight(site, datum + shift, pitch);
    const t = site.trial(cut, 0, pitch);
    const { row } = t.q,
      station = row.fixed.fitting!.join;
    if (Math.abs(station.y - datum - shift) > 1e-10)
      throw Error("Stack height changed");
    const over = held ? existing(original.over, t.over) : t.over;
    const gaps = [row.physical.gap, over.clearance];
    const status =
      t.status === "blocked"
        ? "wood"
        : over.clearance < -1e-9
          ? "collision"
          : gaps.some((n) => n < 1e-9) ||
              !over.pass ||
              (!held && !t.seat?.pass) ||
              Math.abs(row.extra.reserve) < 1e-9
            ? "unresolved"
            : row.extra.reserve < 0
              ? "allowance"
              : "conditional";
    return { cut, station, t, shift, held, over, status, pitch } as const;
  }
  const marks = Array.from({ length: 17 }, (_, i) => {
    const shift = (i - 8) / 64;
    return { fixed: at(shift, true), free: at(shift, false) };
  });
  function nearest(shift: number, held: boolean) {
    return (
      marks
        .map((m) => (held ? m.fixed : m.free))
        .filter((m) => m.status === "conditional")
        .sort(
          (a, b) => Math.abs(a.shift - shift) - Math.abs(b.shift - shift),
        )[0] ?? null
    );
  }
  function pitches(shift: number, held: boolean) {
    const options = Array.from({ length: 21 }, (_, i) =>
      at(shift, held, (500 + i) / 2000),
    );
    const margin = (row: ReturnType<typeof at>) =>
      Math.min(row.over.clearance, row.t.q.row.extra.reserve);
    const passing = options
      .filter((r) => r.status === "conditional")
      .sort((a, b) => margin(b) - margin(a));
    return { options, passing, best: passing[0] ?? null };
  }
  return { site, datum, original, at, marks, nearest, pitches };
}
export type BranchStudy = ReturnType<typeof branchStudy>;
export type BranchRow = ReturnType<BranchStudy["at"]>;
export function branchPacket(shift: number, held: boolean, pitch = 0.25) {
  const { at, site, original, datum } = branchStudy();
  const { t, over, status, station } = at(shift, held, pitch);
  if (status !== "conditional")
    throw Error("No verified branch at this height");
  const { initial } = site.main;
  return {
    ...wallPacket(t.q, undefined, true, "print", "left"),
    ...crossingRecord(over, held ? undefined : t.seat!),
    pins: {
      hold: "b",
      fixedFeed: initial.B.pipes.feed,
      initialB: initial.B.pipes.diagonal,
      rigidOffset: held ? original.over.pipes : undefined,
      riser: [initial.row.fixed.base.t.seat, initial.row.fixed.start],
      holes: initial.row.posts.map((p) => p.p),
    },
    branch: { station, datum, shift, held, gluedFor, pitch },
    scope:
      "Single synthetic wall. A stack junction fixed in XYZ, rotation around stack free. Only the stated upper hand and terminal pair. B upper offset stays installed if held. Geometry only. Access, sequence, framing and profiles unverified.",
  };
}
