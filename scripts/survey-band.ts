import { surveyBands } from "../src/triple/survey-band";
import { bandCorners, sources, type Delta } from "../src/triple/outlet-box";
import { type Challenge } from "../src/triple/return-batch";
import { heightRange, measure } from "../src/triple/height-range";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  if (q.id !== "A17" && q.id !== "B26") continue;
  const p = heightRange(q).p!,
    original = measure(q, p, 0, "family").build.cuts[0];
  for (const source of sources)
    for (const { band, box, tried, checked } of surveyBands(
      q,
      original,
      source,
    )) {
      const points: Delta[] = [
        ...bandCorners(band),
        [0, (band.low + band.high) / 2, 0],
        [0.047, (band.low + 2 * band.high) / 3, -0.031],
        [-0.025, (2 * band.low + band.high) / 3, 0.057],
      ];
      const plans = box
        ? points.map((d) => {
            const { s, build } = box.at(d, source);
            return { s, build, d };
          })
        : [];
      console.log(
        JSON.stringify({
          id: q.id,
          band,
          original,
          plans,
          normals: box?.responses[0].normals,
          tried,
          checked,
        }),
      );
    }
}
