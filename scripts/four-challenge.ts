import { strict as assert } from "node:assert";
import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { solve, settings, serialize } from "../src/paired/trial";
import { verifyCuts } from "../src/paired/verify";
import { linkCover } from "../src/paired/link-cover";

const [input, out, mode] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(input, "utf8"));
// Exhaust every known positive with a straight leg before trusting
// any negative from the enclosure used on the withheld arrangements.
if (mode === "check-cover") {
  for (const row of cases) {
    const link = { id: "bridge", ...row.reference.tubes.bridge };
    assert.equal(linkCover(row.site, [link])?.excluded, false, row.id);
  }
  console.log(cases.length, "positives with a straight leg retained");
} else {
  const start = performance.now();
  for (const { site, pin, known, expected, axes, fixed = [] } of cases) {
    const replay = verifyCuts(
      {
        A: { x: axes?.A ?? site.A.x, grade: known.grades.A },
        B: { x: axes?.B ?? site.B.x, grade: known.grades.B },
        bores: { A: site.A.x, B: site.B.x },
        aDiameter: site.A.diameter,
        bDiameter: site.B.diameter,
        vents: known.grades,
        dualCuts: known.cuts,
      },
      known.ends,
      [pin, ...fixed],
    );
    assert.deepEqual(
      replay.errors,
      expected === "fit" ? [] : ["A allowance", "B allowance"],
    );
  }
  writeFileSync(out, "", { flag: "wx" });
  let i = 0;
  for (const { site, pin, id, known, fixed = [] } of cases) {
    for (const locked of [true, false]) {
      const t = solve({
        ...settings,
        site: locked ? { ...site, vents: known.grades } : site,
        pins: [pin, ...fixed],
        policy: "both",
      });
      const { selected, ends } = serialize(t);
      appendFileSync(
        out,
        JSON.stringify({
          id,
          locked,
          excluded: t.link?.excluded,
          cutoff: t.query.cutoff,
          selected,
          ends,
        }) + "\n",
      );
    }
    if (++i % 48 === 0)
      console.error(
        i,
        "cases",
        ((performance.now() - start) / 1000).toFixed(2),
        "seconds",
      );
  }
}
