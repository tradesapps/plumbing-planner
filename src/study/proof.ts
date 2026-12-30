import { validate, type Site } from "./site";

// Proof scope: the rigid, in-plane assembly in this study. Decimal inputs
// in millionths of an inch. Dyadic grade bands tile [1/4,1/2] in/ft.
// No rounded root or point-sampling result is used to exclude a band.
type Reason = "fall" | "bore" | "axis" | "main";
type Leaf = { index: number; depth: number; reason: Reason };
export type Certificate = { scope: "physical" | "reserve"; cover: Leaf[] };
const unit = 1000000n;
const micro = (n: number) => BigInt(Math.round(n * 1e6));
const sq = (x: bigint) => x * x;
const depthLimit = 26;

function bound(
  s: Site,
  depth: number,
  index: number,
  physical: boolean,
): Reason | null {
  if (s.shallow) return "main"; // even the OD exceeds this bore
  if (s.plumb) return "axis"; // a plumb drop makes a rigid 90° exit horizontal
  const base = 1n << BigInt(depth),
    lo = base + BigInt(index),
    hi = lo + 1n,
    den = 4n * base;
  // Even the greatest grade fails the diagonal fall condition.
  if (sq(2305n * hi) < 2n * sq(576n * den + hi)) return "fall";
  const OD = physical ? 2375000n : 2500000n;
  const D = micro(s.diameter),
    dx = micro(s.offset);
  // At every pair of board faces, the projected pipe must fit across
  // the space between the left rim of one and right rim of the other.
  // Maximize the available width, minimize the projected diameter.
  // Coordinates are relative to the deck hole. Y in quarter-inches.
  const yz = [
    [0n, -3n],
    [0n, 0n],
    [dx, 0n],
    [dx, 6n],
  ];
  for (const [xi, yi] of yz)
    for (const [xj, yj] of yz) {
      const dy = yi - yj;
      const width =
        (D + xj - xi) * 48n * den + dy * unit * (dy >= 0n ? hi : lo);
      if (width < 0n || sq(width) < sq(OD) * (sq(48n * den) + sq(4n * lo)))
        return "bore";
    }
  return null;
}

export function exclude(s: Site, physical = false): Certificate | null {
  validate(s);
  const cover: Leaf[] = [];
  function visit(depth: number, index: number): boolean {
    const reason = bound(s, depth, index, physical);
    if (reason) {
      cover.push({ depth, index, reason });
      return true;
    }
    // Unsettled, including a singleton or a cutoff. Never promote to proof.
    if (depth >= depthLimit || cover.length >= 128) return false;
    return visit(depth + 1, 2 * index) && visit(depth + 1, 2 * index + 1);
  }
  return visit(0, 0)
    ? { scope: physical ? "physical" : "reserve", cover }
    : null;
}

// Verify contiguous, ordered coverage including both grade endpoints and
// recheck every leaf against the supplied site. No trust in a saved verdict.
export function verify(s: Site, proof: Certificate) {
  validate(s);
  if (
    !proof ||
    !["physical", "reserve"].includes(proof.scope) ||
    !Array.isArray(proof.cover) ||
    proof.cover.length > 128
  )
    return false;
  let cursor = 0;
  for (const leaf of proof.cover) {
    if (!leaf) return false;
    const { depth, index, reason } = leaf;
    if (
      !Number.isInteger(depth) ||
      depth < 0 ||
      depth > depthLimit ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= 2 ** depth
    )
      return false;
    const width = 2 ** (depthLimit - depth);
    if (
      index * width !== cursor ||
      !reason ||
      bound(s, depth, index, proof.scope === "physical") !== reason
    )
      return false;
    cursor += width;
  }
  return cursor === 2 ** depthLimit;
}
