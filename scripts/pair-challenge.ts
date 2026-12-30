// Run from the repo root with vite-node. The site is the only source
// of input to findPair. No fixture here supplies a preferred assembly.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { performance } from "node:perf_hooks";
import { assemble, branch } from "../src/paired/assembly";
import { verifyCuts } from "../src/paired/verify";
import { findPair, reproduce } from "../src/paired/search";
const [, , source, out, policy = "adaptive"] = process.argv;
const data = JSON.parse(readFileSync(source, "utf8"));
const groups = new Map();
const details = [];
let maxError = 0;
const start = performance.now();
for (const { id, site, reference, group } of data) {
  const { cut, grades, tubes, expected } = reference;
  const at = (side: "A" | "B") => ({
    x: reference.axes?.[side] ?? site[side].x,
    grade: grades[side],
  });
  const result = verifyCuts(
    {
      A: at("A"),
      B: at("B"),
      cut,
      bores: { A: site.A.x, B: site.B.x },
      aDiameter: site.A.diameter,
      bDiameter: site.B.diameter,
    },
    tubes,
  );
  // Check the independently constructed positive or negative control and
  // verify compatibility with the geometric model before scoring recovery.
  if (expected === "fit") assert.deepEqual(result.errors, [], id);
  else if (expected === "reserve")
    assert.deepEqual(
      result.errors,
      reference.axes ? ["A allowance", "B allowance"] : ["A allowance"],
      id,
    );
  else assert.deepEqual(result.errors, ["B collision", "B allowance"], id);
  const witness = assemble(
    branch("A", at("A"), site.A.diameter, false, cut, site.A.x),
    branch("B", at("B"), site.B.diameter, false, 0, site.B.x),
  );
  assert.equal(
    witness.status,
    expected === "blocked" ? "branch" : expected,
    id,
  );
  for (const [key, p] of Object.entries(witness.cuts)) {
    assert.equal(tubes[key].size, p.size);
    maxError = Math.max(
      maxError,
      p.a.distanceTo(tubes[key].a),
      p.z.distanceTo(tubes[key].z),
    );
  }
  assert.ok(maxError < 1e-8, id);
  const g = groups.get(group) ?? {
    count: 0,
    direct4: 0,
    found0: 0,
    found21: 0,
    found100: 0,
    near: 0,
    hard: 0,
    open: 0,
    nominalWithCenterReserve: 0,
    atBranchMinimum: 0,
    smallerThanOneSixteenth: 0,
    noConnectorTickAtSelectedGrades: 0,
  };
  groups.set(group, g);
  g.count++;
  // Frozen baseline for #232 is 2a14051. Legacy comparison restricted
  // to the original four grades per wall, fixed centered X, no offset.
  const direct = [0.25, 0.375, 0.4375, 0.5].map((g) =>
    branch("A", { x: site.A.x, grade: g }, site.A.diameter),
  );
  const b = [0.25, 0.375, 0.4375, 0.5].map((g) =>
    branch("B", { x: site.B.x, grade: g }, site.B.diameter),
  );
  const old = direct.some((a) =>
    b.some((q) => assemble(a, q).status === "fit"),
  );
  if (old) g.direct4++;
  const run = (n: number) => findPair(structuredClone(site), n, [], policy);
  const z = run(0),
    early = run(21),
    all = run(100);
  if (z.fit.length) g.found0++;
  if (early.fit.length) g.found21++;
  if (all.fit.length) g.found100++;
  else if (all.near.length) g.near++;
  else if (all.answer === "openings-block-patterns") g.hard++;
  else g.open++;
  if (expected === "fit") {
    assert.equal(z.answer, "cutoff", id);
    assert.ok(["found", "cutoff"].includes(early.answer), id);
    assert.ok(["found", "menu-miss"].includes(all.answer), id);
  } else if (!reference.axes) {
    assert.equal(all.fit.length, 0, id);
    assert.equal(
      all.answer,
      expected === "blocked"
        ? "openings-block-patterns"
        : "allowance-blocks-patterns",
      id,
    );
  }
  assert.equal(all.cutoff, false, id);
  const selected = all.fit[0] ?? all.near[0] ?? null;
  if (selected?.status === "fit") {
    if (selected.clearance >= 1 / 32) g.nominalWithCenterReserve++;
    if (selected.branchFall <= 0.25000001) g.atBranchMinimum++;
    if (selected.gap < 1 / 16) g.smallerThanOneSixteenth++;
    if (selected.window && !selected.window.tape)
      g.noConnectorTickAtSelectedGrades++;
  }
  const replay = selected ? reproduce(site, selected) : null;
  details.push({
    id,
    site,
    expected,
    old,
    early: early.answer,
    answer: all.answer,
    tried: all.tried,
    selected,
    tubes: replay
      ? Object.fromEntries(
          Object.entries(replay.r.cuts).map(([k, p]) => [
            k,
            { size: p.size, a: p.a, z: p.z },
          ]),
        )
      : null,
  });
}
writeFileSync(out, JSON.stringify(details));
const elapsed = (performance.now() - start) / 1000;
const audit = JSON.parse(
  execFileSync("python3", ["scripts/pair_reference.py", "--audit", out], {
    encoding: "utf8",
  }),
);
console.log(
  JSON.stringify(
    {
      count: data.length,
      policy,
      groups: Object.fromEntries(groups),
      maxReferenceError: maxError,
      audit,
      seconds: elapsed,
    },
    null,
    2,
  ),
);
