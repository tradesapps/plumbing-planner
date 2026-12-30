import { anchoredFour } from "../src/triple/anchored-four";
import { reorient } from "../src/triple/reorient";
import { dropChoice } from "../src/triple/drop-choice";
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
  const fourth = process.argv.includes("--anchor");
  const retry = fourth || process.argv.includes("--reorient");
  for (const pinned of retry ? [true] : [false, true]) {
    let box = outletBox(q, p, pinned);
    let rolls = p.build.rolls;
    const original = box.fixed;
    let method = "original";
    if (retry && box.failure.length) {
      const installed = reorient(q, original);
      if (installed.box) {
        box = installed.box;
        rolls = installed.p.build.rolls;
        method = "held";
      } else {
        const prior = dropChoice(q, p).choice;
        if (prior) {
          box = prior.box;
          method = "previous cut";
        } else {
          const loose = reorient(q);
          if (loose.box) {
            box = loose.box;
            rolls = loose.p.build.rolls;
            method = "new cut";
          } else method = "open";
        }
      }
    }
    const before = method;
    if (fourth && method !== "held" && method !== "original") {
      const anchored = anchoredFour(q, original);
      const option =
        anchored.box || method !== "open" ? anchored : anchoredFour(q);
      if (option.box) {
        box = option.box;
        rolls = option.p.build.rolls;
        method = anchored.box ? "anchored" : "new anchor";
      }
    }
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
        rolls,
        ...(retry ? { original, method, before } : {}),
      }),
    );
  }
}
