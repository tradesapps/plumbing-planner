import {
  add,
  sub,
  div,
  mul,
  sqrt,
  square,
  real,
  unit,
  type I,
} from "../bay/bounds";
import { depthFloor } from "./depth-floor";
import { uncertainty } from "./height-range";
import type { Challenge } from "./return-batch";

const lower = (n: I) => Number(n.lo) / Number(unit);
const upper = (n: I) => Number(n.hi) / Number(unit);

// With two leading sixties, charge the minimum grade on Z and compare
// the excess needed at two opposite readings. All directions stay fixed.
// A change in the first spacing is limited by the second-center window.
// Each later cut can grow only by the length available below that window.
function twoSixties(q: Challenge, drop: number) {
  const { s, gate } = q,
    t = s.end;
  if (!gate || t.grade !== 0.25 || (gate.left <= 36 && gate.right >= 36))
    return null;
  const m = real(Math.min(Math.abs(gate.left - 36), Math.abs(gate.right - 36)));
  const width = sub(real(gate.right), real(gate.left));
  const r = real(uncertainty),
    g = div(real(1), real(48));
  const maxDrop = sub(
    sub(real(s.startY), real(drop)),
    add(real(1.31), real(t.y)),
  );
  const H = sub(sub(maxDrop, r), mul(g, add(real(t.z), r)));
  const minD = real(4.37);
  const dMax = div(H, sub(real(0.5), mul(g, sqrt(real(0.75)))));
  if (dMax.lo <= 0n) return null;
  const lateral = div(m, dMax);
  const z2 = sub(real(0.75), square(lateral));
  if (z2.lo < 0n) return null;
  const first = mul(minD, sub(real(0.5), mul(g, sqrt(z2))));
  const spare = sub(H, first);
  const change = sub(
    mul(mul(real(2), r), add(real(1), g)),
    mul(H, div(width, m)),
  );
  // All later center spacings have fall per unit length >=1/sqrt(2305).
  // The outlet has zero excess at 1/48. First remaining spacing >=3.75,
  // subsequent ones >=3.13 and must also leave room for that first one.
  const later = mul(
    sub(add(maxDrop, r), mul(real(0.5), minD)),
    sqrt(add(real(1), square(real(48)))),
  );
  const ratio = Math.max(
    1,
    upper(div(later, real(3.75))),
    upper(div(sub(later, real(3.75)), real(3.13))),
  );
  const available = upper(
    mul(real(ratio - 1), real(Math.max(0, upper(spare)))),
  );
  return {
    spare: upper(spare),
    ratio,
    needed: lower(change),
    available,
    excluded: spare.hi < 0n || lower(change) > available + 1e-8,
  };
}
export function heldDepth(q: Challenge, drop: number, exposure = 0.25) {
  const s = q.s,
    t = s.end;
  if (
    s.x !== 36 ||
    s.startY !== 3.9375 ||
    !(drop >= 1.5 && drop <= 20) ||
    t.grade < 0.25 ||
    t.grade > 1
  )
    throw Error("Check pinned survey");
  const high = depthFloor(
    {
      ...s,
      source: "family",
      end: { ...t, y: t.y + uncertainty, z: t.z + uncertainty },
    },
    exposure,
  );
  const rows = high.rows.map((row) => ({
    ...row,
    short: row.short + drop - s.startY - 1.5,
  }));
  const possible = rows.filter((row) => row.short <= 1e-8);
  const excess =
    exposure === 0.25 &&
    possible.length === 1 &&
    possible[0].a === 60 &&
    possible[0].b === 60
      ? twoSixties(q, drop)
      : null;
  return {
    rows,
    possible,
    excess,
    status: !possible.length ? "high" : excess?.excluded ? "range" : "open",
  };
}
