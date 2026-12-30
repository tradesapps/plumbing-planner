import { uncertainty } from "./height-range";
import type { Challenge } from "./return-batch";

// Projection along the last straight removes its unknown length.
// With a fixed first center and fixed axes, second-center X is linear
// in (lateral travel, fall beyond receiver grade). Two opposite readings
// scale that pair, and the center offset, by 1 ± uncertainty / scale.
export function windowBound(q: Challenge) {
  if (!q.gate) return null;
  const { left, right } = q.gate;
  const { x, end } = q.s;
  const grade = end.grade / 12;
  if (!(left < right && grade >= 0 && end.z > 0 && end.y < -0.75))
    throw Error("Unsupported window");
  const center = Math.abs((right + left) / 2 - x);
  const width = right - left;
  const lateral = Math.abs(end.x - x);
  const slopeCost = grade * end.z;
  // The first hub center must be below the deck by its 1.5 inch
  // assumed radius. Also report the weaker deck-only version.
  function bound(radius: number) {
    const maxFall = -0.75 - radius - end.y;
    const scale = Math.max(
      lateral,
      slopeCost / (1 + grade),
      Math.abs(maxFall - slopeCost) / (1 + grade),
    );
    const needed =
      scale > uncertainty ? (2 * center * uncertainty) / scale : 2 * center;
    const maxError = center > width / 2 ? (width * scale) / (2 * center) : null;
    return { needed, maxError, excluded: needed > width + 1e-8, scale };
  }
  return { center, width, deck: bound(0), profile: bound(1.5) };
}
