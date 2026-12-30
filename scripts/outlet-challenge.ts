// Evaluate a frozen site/axis/pin protocol. No reference grades, stations,
// fitting choice or connector cut enter discovery. "prior" uses only the
// existing slide policy followed by a separate centered B search.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { assemble, branch, type Pin } from "../src/paired/assembly";
import {
  findPair,
  reproduce,
  type PairSite,
  type Policy,
} from "../src/paired/search";
import { verifyCuts } from "../src/paired/verify";
import { Vector3 } from "three";
import { coverage } from "../src/paired/spacing";

const [, , input, out, mode = "prior"] = process.argv;
const policies: Policy[] =
  mode === "prior" ? ["slide", "opposite"] : [mode as Policy];
function discover(site: PairSite, pins: Pin[], budget: number) {
  let tried = 0,
    cutoff = false;
  const fit = [],
    near = [];
  for (const policy of policies) {
    const p = findPair(site, budget - tried, pins, policy);
    tried += p.tried;
    cutoff ||= p.cutoff;
    fit.push(...p.fit);
    near.push(...p.near);
    if (fit.length) break;
  }
  assert.ok(tried <= budget);
  const q = fit[0] ?? near[0];
  const r = q ? reproduce(site, q, pins).r : null;
  return {
    tried,
    cutoff,
    selected: q ?? null,
    ends: r
      ? Object.fromEntries(
          Object.entries(r.cuts).map(([k, p]) => [
            k,
            { a: p!.a, z: p!.z, size: p!.size },
          ]),
        )
      : null,
  };
}
const data = JSON.parse(readFileSync(input, "utf8"));
const groups = new Map();
let worst = 0;
const details = [];
const start = performance.now();
for (const { id, group, site, pins: raw, reference: gold } of data) {
  const pins: Pin[] = raw.map((p: Pin) => ({
    ...p,
    a: new Vector3().copy(p.a),
    z: new Vector3().copy(p.z),
  }));
  assert.ok(
    coverage(site).physical.excluded,
    id + " control on the first two patterns",
  );
  if (gold.tubes) {
    const A = { x: gold.axes.A, grade: site.vents.A },
      B = { x: gold.axes.B, grade: site.vents.B };
    const q = verifyCuts(
      {
        A,
        B,
        vents: site.vents,
        bores: { A: site.A.x, B: site.B.x },
        aDiameter: site.A.diameter,
        bDiameter: site.B.diameter,
        cut: gold.cut,
        offsetSide: "B",
      },
      gold.tubes,
      pins,
    );
    assert.deepEqual(
      q.errors,
      gold.expected === "fit" ? [] : ["A allowance"],
      id,
    );
    const r = assemble(
      branch("A", A, site.A.diameter, false, 0, site.A.x),
      branch("B", B, site.B.diameter, false, gold.cut, site.B.x),
    );
    assert.equal(r.status, gold.expected, id);
    for (const [k, p] of Object.entries(r.cuts)) {
      worst = Math.max(
        worst,
        p!.a.distanceTo(gold.tubes[k].a),
        p!.z.distanceTo(gold.tubes[k].z),
      );
    }
    assert.ok(worst < 1e-8, id);
  }
  const name = group + (pins.length ? "-held" : "");
  const metrics = groups.get(name) ?? {
    n: 0,
    steps: {},
    tight: 0,
    worstGap: Infinity,
  };
  groups.set(name, metrics);
  metrics.n++;
  for (const budget of [0, 1, 5, 21, 100]) {
    const stats = (metrics.steps[budget] ??= {
      fit: 0,
      reserve: 0,
      empty: 0,
      cutoff: 0,
    });
    const row = discover(structuredClone(site), pins, budget);
    const status = row.selected?.status ?? "empty";
    stats[status]++;
    stats.cutoff += Number(row.cutoff);
    if (budget === 100) {
      if (row.selected) {
        assert.equal(status, gold.expected, id);
        metrics.tight += Number(row.selected.gap < 1 / 16);
        metrics.worstGap = Math.min(metrics.worstGap, row.selected.gap);
      }
      details.push({ id, ...row });
    }
  }
}
writeFileSync(out, JSON.stringify(details));
const audit = JSON.parse(
  execFileSync(
    "python3",
    ["-B", "scripts/outlet_reference.py", "--audit", out],
    { encoding: "utf8" },
  ),
);
console.log(
  JSON.stringify(
    {
      mode,
      sites: details.length,
      referenceMaxError: worst,
      ...audit,
      seconds: (performance.now() - start) / 1000,
      groups: Object.fromEntries(groups),
    },
    null,
    2,
  ),
);
