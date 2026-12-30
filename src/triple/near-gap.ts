import type { Challenge } from "./return-batch";
import { anchoredFour } from "./anchored-four";
import { flexFour } from "./flex-four";
import { corners, sources } from "./outlet-box";

// Reproduce one grid step on demand. Always replay the cuts instead of
// treating the requested threshold as the actual visible distance.
export function compareGap(q: Challenge, held: number, ticks: number) {
  if (!Number.isInteger(ticks) || ticks < 0 || ticks >= 16)
    throw Error("Expected 0–15 sixty-fourths");
  const exposure = ticks / 64;
  const center = anchoredFour(q, held, undefined, exposure);
  const result = center.box ? center : flexFour(q, held, exposure);
  const box = result.box;
  if (!box) return null;
  const values = sources.flatMap((source) =>
    corners.map((d) => {
      const p = box.at(d, source);
      return { source, d, visible: p.exposed };
    }),
  );
  const worst = values.reduce((x, y) => (x.visible < y.visible ? x : y));
  return {
    box,
    worst,
    centered: !!center.box,
    shortfall: Math.max(0, 0.25 - worst.visible),
  };
}
