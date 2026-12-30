import type { Challenge } from "./return-batch";
import { anchoredFour } from "./anchored-four";
import { type Band, type Reference } from "./outlet-box";
import { uncertainty } from "./height-range";
export function surveyBands(q: Challenge, drop: number, source: Reference) {
  return [0, 1, 2, 3].map((i) => {
    const band: Band = {
      low: ((i - 2) * uncertainty) / 2,
      high: ((i - 1) * uncertainty) / 2,
      source,
    };
    return { band, ...anchoredFour(q, drop, band) };
  });
}
