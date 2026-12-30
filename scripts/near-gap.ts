import { compareGap } from "../src/triple/near-gap";
import { type Challenge } from "../src/triple/return-batch";
import { corners, type Delta } from "../src/triple/outlet-box";
import { measure, heightRange } from "../src/triple/height-range";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  if (!["A17", "B26"].includes(q.id)) continue;
  const held = measure(q, heightRange(q).p!, 0, "family").build.cuts[0];
  for (let ticks = 15; ticks >= 0; ticks--) {
    const result = compareGap(q, held, ticks);
    const interior: Delta[] = [
      [0, 0, 0],
      [0.023, -0.054, 0.051],
      [-0.041, 0.026, -0.056],
    ];
    const checks = result?.box.responses.map(({ normals, source }) => ({
      normals,
      source,
      plans: [...corners, ...interior].map((d) => {
        const { s, build } = result.box.at(d, source);
        return { s, build, d, minimumExposed: ticks / 64 };
      }),
    }));
    console.log(
      JSON.stringify({
        id: q.id,
        held,
        ticks,
        checks,
        shortfall: result?.shortfall,
        worst: result?.worst,
      }),
    );
    if (result) break;
  }
}
