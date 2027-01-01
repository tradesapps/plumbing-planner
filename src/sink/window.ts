import { PIPE_OD } from "../data/fittings";
import { elevationWindows, type ElevationRange } from "../grade";
import { v } from "../geom";

/** Positive depths below the old entry. Only the entry is free to move. */
export interface SinkSection {
  arm: number;
  wall: number;
  start: number;
  tee: number;
  entry: ElevationRange;
  error: number;
  bore?: number;
}
export const reference: SinkSection = {
  arm: 12,
  wall: 24,
  start: 0.5,
  tee: 0.5,
  entry: { low: 0, high: 3 },
  error: 0,
};
const pin = (y: number) => ({ low: y, high: y });
export const stud = {
  thickness: 1.5,
  hole: 2.125,
  od: PIPE_OD[1.5],
  allowance: 0.125,
};

function grade(s: SinkSection, e: number) {
  // To guarantee one setting, take the lowest possible arm and highest tee.
  const a = -(s.start + e),
    b = -(s.tee - e);
  const result = elevationWindows(
    [v(0, a, s.arm), v(0, 0, 0), v(-s.wall, b, 0)],
    0.25,
    [pin(a), { low: -s.entry.high, high: -s.entry.low }, pin(b)],
  );
  if (!result.ok)
    return {
      band: null,
      stop: result,
      lowerTee: result.section === 2 ? result.shortfallIn : null,
    };
  const w = result.windows[1];
  return { band: { low: -w.high, high: -w.low }, stop: null, lowerTee: 0 };
}

// In a square-drilled horizontal bore the tilted cylinder cuts an ellipse.
// Both offsets are vertical, so the farthest point is a major-axis tip.
// The worst face and every endpoint of the survey box suffice by convexity.
export function boreMargins(s: SinkSection, depth: number, extra: number) {
  if (s.bore === undefined) throw Error("No bore specified");
  let top = Infinity,
    bottom = Infinity;
  for (const sign of [-1, 1]) {
    const pitch = (s.tee + sign * s.error - depth) / s.wall;
    const room = stud.hole / 2 - ((stud.od + extra) / 2) * Math.hypot(1, pitch);
    for (const side of [-1, 1]) {
      const delta =
        depth + (pitch * (s.wall + side * stud.thickness)) / 2 - s.bore;
      top = Math.min(top, room + delta - s.error);
      bottom = Math.min(bottom, room - delta - s.error);
    }
  }
  return { top, bottom };
}

// For a centered stud and wall run >= 12", top slack increases with depth
// and bottom slack decreases. Even the nearer edge moves by >= 0.4375 per
// inch, more than the projected radius can change (<= 1.0125 / 12).
function through(s: SinkSection, band: ElevationRange | null, extra: number) {
  if (!band || s.bore === undefined) return band;
  const limit = (good: number, bad: number, side: "top" | "bottom") => {
    if (boreMargins(s, good, extra)[side] < 0) return null;
    if (boreMargins(s, bad, extra)[side] >= 0) return bad;
    for (let i = 0; i < 58; i++) {
      const mid = (good + bad) / 2;
      if (boreMargins(s, mid, extra)[side] >= 0) good = mid;
      else bad = mid;
    }
    return good;
  };
  const low = limit(band.high, band.low, "top");
  const high = limit(band.low, band.high, "bottom");
  return low === null || high === null || high < low ? null : { low, high };
}

export function sinkWindow(s: SinkSection) {
  if (
    ![
      s.start,
      s.tee,
      s.arm,
      s.wall,
      s.entry.low,
      s.entry.high,
      s.error,
      s.bore ?? 0,
    ].every(Number.isFinite) ||
    s.error < 0 ||
    s.arm <= 0 ||
    s.wall < 12 ||
    s.entry.low > s.entry.high
  )
    throw Error(
      "Use finite heights, nonnegative error, positive arm and at least 12 inches inside the wall",
    );
  const g = grade(s, s.error);
  const physical = through(s, g.band, 0);
  const full = through(s, physical, stud.allowance);
  return { ...g, physical, full };
}

// Tee movement changes the slope and both bore crossings together. Locate
// the earliest tee depth meeting grade and the upper lip. At the shallowest
// entry that clears that lip, the lower lip can only get tighter as the tee
// descends (see docs/blind-234/entry.md). Feasible settings form an interval.
export function teeWindow(
  s: SinkSection,
  maxLowering: number,
  target: "full" | "physical",
) {
  if (!Number.isFinite(maxLowering) || maxLowering < 0)
    throw Error("Invalid tee travel");
  const first = sinkWindow(s);
  if (first.lowerTee === null || first.lowerTee > maxLowering) return null;
  const extra = target === "full" ? stud.allowance : 0;
  const site = (move: number) => ({ ...s, tee: s.tee + move });
  const reached = (move: number) => {
    const test = site(move);
    const { band } = grade(test, s.error);
    return (
      !!band &&
      (s.bore === undefined || boreMargins(test, band.high, extra).top >= 0)
    );
  };
  const usable = (move: number) => !!sinkWindow(site(move))[target];
  let low = first.lowerTee;
  if (!reached(low)) {
    if (!reached(maxLowering)) return null;
    let a = low,
      b = maxLowering;
    for (let i = 0; i < 55; i++) {
      const m = (a + b) / 2;
      if (reached(m)) b = m;
      else a = m;
    }
    low = b;
  }
  if (!usable(low)) return null;
  let high = maxLowering;
  if (!usable(high)) {
    let a = low,
      b = high;
    for (let i = 0; i < 55; i++) {
      const m = (a + b) / 2;
      if (usable(m)) a = m;
      else b = m;
    }
    high = a;
  }
  // A first possible continuous setting may be at contact. Offer a separate
  // verified adjustment on tape, measured from the original tee.
  const tick = Math.ceil(low * 16) / 16;
  return { low, high, mark: tick <= high && usable(tick) ? tick : null };
}

export type Pair = { move: number; depth: number };
export function compareMoves(s: SinkSection, target: "physical" | "full") {
  const travel = teeWindow(s, 3, target);
  const pairs: Pair[] = [];
  for (let t = 0; t <= 48; t++) {
    const move = t / 16,
      band = sinkWindow({ ...s, tee: s.tee + move })[target];
    if (!band) continue;
    if (s.entry.low === s.entry.high) {
      pairs.push({ move, depth: s.entry.low });
      continue;
    }
    for (
      let i = Math.ceil(band.low * 16);
      i <= Math.floor(band.high * 16);
      i++
    ) {
      pairs.push({ move, depth: i / 16 });
    }
  }
  let exact: Pair | null = null;
  if (travel) {
    const move = (travel.low + travel.high) / 2;
    const band = sinkWindow({ ...s, tee: s.tee + move })[target];
    if (band) exact = { move, depth: (band.low + band.high) / 2 };
  }
  return { travel, pairs, exact };
}

// Placement error is additional to survey error. The fixed entry cannot
// move. A selected entry and tee can each be set high or low independently.
// Convexity of all grade and aperture constraints makes the corners sufficient.
export function toleratesSettingError(
  s: SinkSection,
  pair: Pair,
  target: "physical" | "full",
  error = 1 / 64,
) {
  if (!Number.isFinite(error) || error < 0)
    throw Error("Invalid setting error");
  if (pair.depth < s.entry.low || pair.depth > s.entry.high) return false;
  const entryError = s.entry.low === s.entry.high ? [0] : [-error, error];
  for (const dt of [-error, error]) {
    for (const dx of entryError) {
      const depth = pair.depth + dx;
      const actual = { ...s, tee: s.tee + pair.move + dt, entry: pin(depth) };
      if (!sinkWindow(actual)[target]) return false;
    }
  }
  return true;
}
