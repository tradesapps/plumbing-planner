import type { CrossingB } from "./cross-b";
import { opposedSeats } from "./seat-b";

// Charlotte 130, 2 inch ABS. DC-DWV p.25 and TM-PL p.64.
// Only the length and full / half slide convention are sourced.
// Assume butted ends and an open front. This does not approve the joint.
export const sleeveLength = 1 + 13 / 16;
export const parking = ["inside", "outside", "low", "high"] as const;
export type Parking = (typeof parking)[number];
export function infillWindow(q: CrossingB, park: Parking, piece: number) {
  const closure = opposedSeats(q);
  if (!parking.includes(park) || !Number.isFinite(piece) || piece <= 0)
    throw Error("Check insert");
  const lower = q.connector.b.y;
  // Keep the entire sleeve movement below a conservative slab
  // around the lowest elbow. Include the hub cylinder and ball.
  const upper = q.corners[0].y - 1.25 - 1.5;
  // Only the lower straight is split. Neither parked sleeve
  // participates in the end strokes. They enter after seating.
  const bottomIn = park === "inside" || park === "low";
  const topIn = park === "inside" || park === "high";
  const L = sleeveLength;
  const left = bottomIn ? L / 2 : L;
  const right = topIn ? L / 2 : L;
  const minPiece = Math.max(L, (+bottomIn + +topIn) * L);
  const maxPiece = upper - lower - left - right;
  const low = lower + left,
    high = upper - right - piece;
  return {
    lower,
    upper,
    left,
    right,
    bottomIn,
    topIn,
    park,
    closure,
    piece,
    low,
    high,
    minPiece,
    maxPiece,
    room: Math.min(piece - minPiece, high - low),
  };
}

export function fitInsert(
  q: CrossingB,
  park: Parking,
  piece: number,
  station = 0.5,
) {
  const w = infillWindow(q, park, piece);
  if (!(station >= 0 && station <= 1)) throw Error("Check insert station");
  const s = w.low + (w.high - w.low) * station,
    t = s + piece;
  const cuts = [s - q.start.y, piece, q.pipes[0].b.y - t];
  // Raise the lower stub and lower the upper group for their aligned starts.
  // The central upright must still span the entire vent in elevation.
  const up = q.otherGap + w.closure.maxLift;
  const crosses = q.pipes[2].b.y + w.closure.maxLift - q.bay.at(q.bay.right).y;
  // Open side is +Z, between the same two studs. Limit the test to an
  // isolated vertical corridor below the swept vent and first 324.
  const r = 1.5;
  const access = Math.min(
    q.start.x - q.bay.left - r,
    q.bay.right - q.start.x - r,
    q.start.z + q.extra - r,
    q.bay.face - q.start.z - r,
    q.bay.at(q.bay.left).y - 0.95 - w.upper,
    w.lower - 2.25,
    piece - w.closure.shortfall,
  );
  const margin = Math.min(w.room, up, crosses, access);
  return {
    ...w,
    s,
    t,
    cuts,
    station,
    up,
    crosses,
    access,
    margin,
    pass: margin >= 0,
  };
}
export type Insert = ReturnType<typeof fitInsert>;
export function infillMotion(p: Insert, position: number) {
  if (!p.pass || !(position >= 0 && position <= 1)) throw Error("Check motion");
  const half = sleeveLength / 2;
  const phases = ["Seat both end groups"];
  if (!p.bottomIn)
    phases.push("Bring lower sleeve through front", "Park lower sleeve");
  if (!p.topIn)
    phases.push("Bring upper sleeve through front", "Park upper sleeve");
  phases.push("Bring insert through front", "Center both sleeves");
  const u = position * phases.length;
  const progress = (i: number) => Math.min(1, Math.max(0, u - i));
  const enter = phases.length - 2,
    slide = progress(enter + 1);
  const front = 6 * (1 - progress(enter));
  function sleeve(bottom: boolean) {
    const onInsert = bottom ? p.bottomIn : p.topIn;
    const start = onInsert ? enter : bottom || p.bottomIn ? 1 : 3;
    const sign = bottom ? 1 : -1;
    const offset = onInsert ? half : half - sleeveLength * progress(start + 1);
    return {
      visible: u >= start,
      dy: (bottom ? p.s : p.t) + sign * offset * (1 - slide),
      dz: 6 * (1 - progress(start)),
    };
  }
  return {
    phase: position === 1 ? "Centered at both seams" : phases[Math.floor(u)],
    phases,
    rise: (1 - progress(0)) * p.closure.minLift,
    fall: (1 - progress(0)) * p.closure.maxLift,
    show: u >= enter,
    front,
    lowSleeve: sleeve(true),
    highSleeve: sleeve(false),
  };
}
