import { readFileSync } from "node:fs";
import { append, blank, compile } from "../src/network/tree";
import { screen } from "../src/network/space";
import { solve } from "../src/network/search";
import { v } from "../src/geom";
import type { Site } from "../src/network/model";
const [mode, file, answers] = process.argv.slice(2);
const truth =
  mode === "confirm" ? readFileSync(answers, "utf8").trim().split("\n") : [];
const inputs = readFileSync(file, "utf8").trim().split("\n");
for (const [i, line] of inputs.entries()) {
  const { group, id, site }: { group: string; id: string; site: Site } =
    JSON.parse(line);
  if (truth.length) {
    const answer = JSON.parse(truth[i]);
    const p = site.sources[0];
    let t = append(
      blank(),
      p,
      { points: [p.point, site.out.point], angles: [] },
      site.out.id,
    );
    for (const s of site.sources.slice(1)) {
      const points = answer[s.id].map(([x, y, z]: number[]) => v(x, y, z));
      const host = t.links.find(
        (l) =>
          l.run === p.id && l.b.z > points.at(-1).z && l.a.z < points.at(-1).z,
      )!;
      t = append(
        t,
        s,
        { points, angles: points.slice(2).map(() => 22.5) },
        site.out.id,
        host,
      );
    }
    const r = [...compile(site, t)][0];
    if (!r) throw Error("Missing witness " + id);
    screen(site, r);
    if (r.conflicts.length) throw Error(id + ": " + r.conflicts.join());
    console.log(
      JSON.stringify({
        group,
        id,
        site,
        result: { solutions: [r], blocked: [] },
      }),
    );
  } else {
    const options = { step: Number(mode), maxBends: 2, beam: 16, work: 3000 };
    const result = solve(site, options);
    console.log(JSON.stringify({ group, id, options, site, result }));
  }
}
