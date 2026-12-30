import { dropChoice } from "../src/triple/drop-choice";
import { heightRange } from "../src/triple/height-range";
import type { Challenge } from "../src/triple/return-batch";
import { outletBox, corners } from "../src/triple/outlet-box";
import a from "../tests/triple/returns/A-inputs.json";
import b from "../tests/triple/returns/B-inputs.json";
for (const q of [...a, ...b] as Challenge[]) {
  if (q.group === "shallow") continue;
  const p = heightRange(q).p;
  if (!p) continue;
  const r = dropChoice(q, p),
    hold = outletBox(q, p, true);
  const verified = r.choice?.box.responses.map(({ source, normals }) => ({
    source,
    normals,
    plans: corners.map((d) => {
      const { s, build } = r.choice!.box.at(d, source);
      return { s, build, d };
    }),
  }));
  console.log(
    JSON.stringify({
      id: q.id,
      status: r.status,
      turns: p.s.turns,
      rolls: p.build.rolls,
      reported: hold.fixed,
      held: hold.status,
      outer: r.outer,
      selected: r.choice?.length,
      verified,
    }),
  );
}
