import { throughFive } from "./five-bound";
import { port } from "./tandem";
import { add, div, real, sqrt, square, sub, unit } from "../bay/bounds";

// Eight overlapping strips cover both signs of X, and the highest
// forward displacement in each strip dominates every smaller Z.
// All dimensions enter as outward bounds. Easing the depth by Z/48
// grants exactly the fall saved while retaining the reference run.
// The earlier proof only uses this equivalent depth as a relaxation.
export function excludeFiveDisk(millionths: number, budget = 6000) {
  if (
    !Number.isSafeInteger(millionths) ||
    millionths < 0 ||
    millionths > 125000 ||
    !Number.isSafeInteger(budget) ||
    budget < 0
  )
    throw Error("Check radius or box limit");
  const r = millionths,
    n = 8,
    inch = real(1000);
  const upper = (i: bigint) => Number(i) / Number(unit);
  const mil = (v: number) =>
    add(real(Math.floor(v / 1000)), div(real(v % 1000), inch));
  const strips = [];
  let cells = 0;
  for (let i = 0; i < n; i++) {
    const from = Math.floor((r * i) / n),
      to = Math.ceil((r * (i + 1)) / n);
    // Work in thousandths before squaring to keep the inputs small.
    const z = sqrt(sub(square(mil(r)), square(mil(from))));
    const depth = upper(
      add(real(0.75 - port.y), div(div(z, inch), real(48))).hi,
    );
    const x = upper(div(mil(to), inch).hi);
    const result = throughFive(depth, 0.375, budget - cells, true, x, true);
    cells += result?.cells ?? 0;
    if (!result?.excluded) return { excluded: false, strips, cells };
    strips.push({ from, to, depth, x });
  }
  return { excluded: true, strips, cells };
}
