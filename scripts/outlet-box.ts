import { heightRange } from "../src/triple/height-range";
import type { Challenge } from "../src/triple/return-batch";
import { outletBox, corners, type Delta } from "../src/triple/outlet-box";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";

const interior: Delta[] = [
  [0, 0, 0],
  [0.02071, -0.058, 0.029],
  [-0.055, 0.051, -0.03177],
];
for (const q of [...a, ...b] as Challenge[]) {
  if (q.group === "shallow") continue;
  const p = heightRange(q).p;
  if (!p) continue;
  for (const pinned of [false, true]) {
    const box = outletBox(q, p, pinned);
    const refs = box.responses.map(({ source, normals }) => {
      const plans = box.failure.length
        ? []
        : [...corners, ...interior].map((d) => {
            const { s, build } = box.at(d, source);
            return { s, build, d };
          });
      return { source, plans, normals: plans.length ? normals : [] };
    });
    console.log(
      JSON.stringify({
        id: q.id,
        pinned,
        status: box.status,
        failure: box.failure,
        fixed: box.fixed,
        refs,
        rolls: p.build.rolls,
      }),
    );
  }
}
