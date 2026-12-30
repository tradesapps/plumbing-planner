// Pin inputs are two physical cut ends and a diameter. No station,
// pattern, angles, preferred cuts or branch grade enter the solver.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { Vector3 } from "three";
import {
  branch,
  assemble,
  type TubeId,
  type Pin,
} from "../src/paired/assembly";
import { verifyCuts } from "../src/paired/verify";
import { findPair, reproduce } from "../src/paired/search";

const [, , input, path, run = "validate", policy = "combined"] = process.argv;
const bridge = process.argv.includes("--bridge");
const fresh = process.argv.includes("--fresh");
const cases = JSON.parse(readFileSync(input, "utf8"));
let error = 0;
for (const { id, site, reference: g, expected = "fit" } of cases) {
  const A = { x: g.axes.A, grade: g.grades.A },
    B = { x: g.axes.B, grade: g.grades.B };
  const c = verifyCuts(
    {
      A,
      B,
      aDiameter: site.A.diameter,
      bDiameter: site.B.diameter,
      cut: g.cut,
      offsetSide: g.bends,
      bores: { A: site.A.x, B: site.B.x },
    },
    g.tubes,
  );
  assert.deepEqual(
    c.errors,
    expected === "reserve" ? ["A allowance", "B allowance"] : [],
    id,
  );
  const known = assemble(
    branch(
      "A",
      A,
      site.A.diameter,
      false,
      g.bends === "A" ? g.cut : 0,
      site.A.x,
    ),
    branch(
      "B",
      B,
      site.B.diameter,
      false,
      g.bends === "B" ? g.cut : 0,
      site.B.x,
    ),
  );
  assert.equal(known.status, expected, id);
  for (const [k, v] of Object.entries(known.cuts)) {
    error = Math.max(
      error,
      v!.a.distanceTo(g.tubes[k].a),
      v!.z.distanceTo(g.tubes[k].z),
    );
  }
  assert.ok(error < 1e-8, id);
}
console.error({ known: cases.length, maxError: error });
if (run === "validate") process.exit(0);
const start = performance.now();
const summary = new Map();
if (run !== "resume") writeFileSync(path, "");
const finished = readFileSync(path, "utf8")
  .trim()
  .split("\n")
  .filter(Boolean)
  .map((s) => JSON.parse(s));
let step = 0;
for (const { id, site, shape, reference: g } of cases) {
  const groups: [string, TubeId | null][] = bridge
    ? [["bridge", "bridge"]]
    : [
        ["free", null],
        ["arm", "A.arm"],
        [
          "branch",
          shape === "direct"
            ? "A.branch"
            : shape === "A"
              ? "A.middle"
              : "B.middle",
        ],
        ["inlet", "inlet"],
      ];
  for (const [trial, key] of groups) {
    const pins: Pin[] = key
      ? [
          {
            id: key,
            size: g.tubes[key].size,
            a: new Vector3().copy(g.tubes[key].a),
            z: new Vector3().copy(g.tubes[key].z),
          },
        ]
      : [];
    let row = finished[step];
    if (row) {
      assert.deepEqual([row.id, row.trial], [id, trial]);
    } else {
      const result = findPair(
        structuredClone(site),
        100,
        pins,
        policy as "combined" | "roomier",
        process.argv.includes("--infer-link"),
      );
      const selected = result.fit[0] ?? result.near[0];
      const r = selected ? reproduce(site, selected, pins).r : null;
      const ends = r
        ? Object.fromEntries(
            Object.entries(r.cuts).map(([k, p]) => [
              k,
              { a: p!.a, z: p!.z, size: p!.size },
            ]),
          )
        : null;
      row = {
        id,
        trial,
        tried: result.tried,
        cutoff: result.cutoff,
        selected: selected ?? null,
        ends,
      };
      appendFileSync(path, JSON.stringify(row) + "\n");
    }
    const label = bridge ? id.split("-").at(-1) : shape + "-" + trial;
    const group = summary.get(label) ?? {
      n: 0,
      fit: 0,
      reserve: 0,
      empty: 0,
      cutoff: 0,
      underSixteenth: 0,
      probes: 0,
    };
    group.n++;
    group[row.selected?.status ?? "empty"]++;
    group.underSixteenth += Number(!!row.selected && row.selected.gap < 1 / 16);
    group.probes += row.tried;
    group.cutoff += Number(row.cutoff);
    summary.set(label, group);
    step++;
    if (step % 96 === 0)
      console.error(step, ((performance.now() - start) / 1000).toFixed(1), "s");
  }
}
const audit = JSON.parse(
  execFileSync(
    "python3",
    [
      "-B",
      bridge ? "scripts/bridge_reference.py" : "scripts/hold_reference.py",
      "--audit",
      path,
      ...(fresh ? ["--fresh"] : []),
      ...(process.argv.includes("--grid") ? ["--grid"] : []),
    ],
    { encoding: "utf8" },
  ),
);
console.log(
  JSON.stringify(
    {
      cases: cases.length,
      seed: bridge ? (fresh ? 2321236 : 2321235) : fresh ? 2321234 : 2321233,
      policy,
      inferLink: process.argv.includes("--infer-link"),
      trials: step,
      referenceMaxError: error,
      ...audit,
      seconds: (performance.now() - start) / 1000,
      resumedAt: finished.length,
      counts: bridge ? Object.fromEntries(summary) : undefined,
      groups: bridge ? audit.groups : Object.fromEntries(summary),
    },
    null,
    2,
  ),
);
