# Can Lane 3 recover a known solution?

**Outcome (b) for issue #24, revision 1.** Search works on the open one- and two-lavatory examples. It misses three single-fixture jobs with structure even at the largest tested budget. The checker accepts all eight hand-built witnesses for their specified materials. A fourfold station budget increase left the same construction failures. Step 3 should start with branch and vent construction and the meaning of a negative solver result.

## Review in the Lane 3 viewer

Use two tabs with ABS selected on an editor job with a horizontal main. Open the Lane 3 viewer in each. Import [the planted route](lav-abs/planted.json) in one and [a returned route](lav-abs/returned-25.json) in the other. Both should show `screened`. The wrapper supplies the synthetic site. The active editor supplies the material, so select PVC before inspecting a PVC case. Use the file referenced by each run. Identical networks with the same role share a file. Import `planted.json`, `returned-*.json` or `partial-*.json` as routes.

## Results

**15/40 returned and passed independent replay (37.5%).** At each common budget the return rate was 3/8. All 15 search verdicts agreed with replay. The other 25 calls break down into 13 cutoffs and 12 misses. No return is counted solely because the observer saw a good candidate.

Each cell gives outcome and elapsed milliseconds. S means screened. R means needs_review with four wet-vent eligibility findings. B means the solver reported budget_exhausted. C means the harness stopped after its candidate limit. M means a miss despite an accepted witness. The links give the exact inputs, saved file references, findings and runtime for each case.

| Case | 25 boxes | 3,000 | 12,000 | 100,000 default | 400,000 | Returned |
|---|---:|---:|---:|---:|---:|---:|
| [1 lav ABS](lav-abs/runs.json) | S 740 | S 1280 | S 1791 | S 875 | S 1100 | 5/5 |
| [1 lav PVC](lav-pvc/runs.json) | S 596 | S 992 | S 1342 | S 529 | S 560 | 5/5 |
| [2 opposed lavs ABS](opposed-abs/runs.json) | R 233 | R 12600 | R 15630 | R 25294 | R 21580 | 5/5 |
| [4 lavs ABS](bank-abs/runs.json) | B 369 | B 2369 | C 96764 | C 90910 | C 262791 | 0/5 |
| [4 lavs PVC](bank-pvc/runs.json) | B 209 | B 1885 | C 78885 | C 85413 | C 249196 | 0/5 |
| [Floor shower ABS](floor-abs/runs.json) | B 548 | M 7037 | M 9018 | M 7057 | M 5253 | 0/5 |
| [Wall and joist PVC](wall-pvc/runs.json) | B 1134 | M 6085 | M 14524 | M 7502 | M 5560 | 0/5 |
| [Yellow bracket PVC](bracket-pvc/runs.json) | B 406 | M 4584 | M 10641 | M 6811 | M 4803 | 0/5 |

All calls use 10,000 maximum topologies and a 12 in coarse step. The adapter default is 100,000 boxes. The solver can allocate separate stage budgets and check several networks per box. To bound the session the harness also stops at 10,000 observed candidates, raised to 40,000 for the 4× run. Only the four-fixture jobs reached that additional limit. Their default and 4× runs did **not** finish the requested box sweeps. The harness reports these interruptions as budget_exhausted with rawStatus null. A returned route can still have incomplete optimization.

### Four-fixture diagnostic

For both materials, 25 and 3,000 boxes ended before any candidate materialized. At each larger budget both banks produced a valid observed candidate before the cutoff. The best samples had zero violations, zero unsupported rules and eight wet-vent eligibility findings. Samples minimize the sum of violations, unsupported rules and missing wet-vent paths, then review count, retaining the earliest tie. The independent check of each saved sample appears under `partial`. These six observations bring **candidate generation** to 5/8 at each larger budget, while **solver return** stays at 3/8.

A separate **6,000-box / 40,000-candidate** comparison recovered **2/2** four-fixture jobs. [ABS](bank-abs/returned-6000.json) took 93,466 ms and [PVC](bank-pvc/returned-6000.json) took 46,464 ms. Each checked 11,966 candidates, reached the box limit and returned a yellow Tier 0 route. Replay agreed on needs_review with eight wet-vent eligibility findings, zero violations and zero unsupported rules. Optimization was local and budget-exhausted. The solver can return an incumbent when its own box budget expires. An external stop during refinement cannot return it. Consider exposing the incumbent before lengthy refinement. This comparison covers just the two banks and is excluded from the common-budget denominator.

## Where the search loses the witness

- **Floor shower.** The plant drops into a trap below the deck, exits horizontally at grade and vents directly up to the stack. The single-shower construction places both trap ports at the fixture with a vertical outlet before the drop (port-network-search.ts around 2291). At 100,000 boxes all 612 checked candidates hit unresolved hub geometry, fitting space, horizontal dry vent slope and trap arm fall. The closest has five violations including 5.228 in of fall and a negative 1.862 in fitting gap.
- **Wall and joist.** The plant runs a 6 in arm along the wall to x = 16, vents vertically, then drops at x = 24. The closest candidate connects the vent at the outlet x = 10, leaving zero trap-arm length, and uses a level header from x = 10 to 16 at y = 32.25. See the unshifted takeoff at port-network-search.ts around 2228 and the equal-height header nodes around 2527 and 2728. Every default candidate has the header finding, 601/601 in the reuse case and 591/591 in the bracket case. The closest in each has just these two violations. The bracket candidate actually proposes the yellow enlargement.
- **Negative verdict.** On all three framed jobs the solver itself reports `infeasible` at the larger budgets, even though the yellow coarse stages report `unresolved`. The paired witnesses rule out job-level infeasibility. The experiment records a miss and preserves the raw status. Search code for these decisions remains unchanged.
- **Smallest follow-up.** Reuse the wall job. Allow a nonzero graded trap arm with the takeoff under the supplied stack, preserving the outlet and fixed main. Check that both the ordinary and bracket jobs recover. Then try the shower with a horizontal trap exit below the deck. A solver that has exhausted only its construction templates should report the limits of that coverage.

## Design and limits

[The generator](../../scripts/planted/cases.ts) places fittings by hand in world inches, then derives the fixed main endpoints, stack, fixture outlets and loads. The main and horizontal drains fall 1 in per 48 in of plan travel. Each input includes only authored site facts and demands. The [runner](../../scripts/run-planted.mts) verifies all plants before searching, reads a fresh input for each run and gives search no witness pipes, wye stations, vent selections, proposed holes or topology order. The multi-lavatory inputs list fixtures in reverse of the witness flow order. These jobs exercise the Lane 3 search boundary directly. They do not test the editor-to-job adapter.

The PVC wall pair has a straight fixed 3 in main crossing the only joist at x = 8. New joist bores are disabled. One site has a 3.75 in existing opening through an 11.25 in joist. The other has a 2.5 in opening through a 9.25 in joist. The 3.5 in pipe OD alone exceeds the shallow joist's 3.083 in unreinforced limit. The witness enlarges to 3.75 in with a priced metal bracket (106). Removing the declared crossing fails, as does treating the enlargement as ordinary. This is yellow-only under the modeled rules, subject to structural review.

For each case, `input.json` is the search job, `preflight.json` records witness findings, and `runs.json` records the five common runs (plus the separate comparison for the banks) with stage outcomes, runtime, candidate counts, per-rule violation frequencies and independent findings. Search time includes the observer and excludes file loading and replay. Times are indicative because runs shared CPUs. The same site's unmodified inputs and specified material are used for direct replay and replay after viewer JSON import. A pass means screened or needs_review with no violations, unsupported rules or missing wet-vent air path. Eligibility advisories remain open. No construction sign-off follows from a pass.

The related synthetic geometries limit generalization to field jobs. The single-lavatory materials also use different arm lengths. The measured bathroom remains separate on #25 pending the WC fall origin and stack position. Its existing shared drain still fails with 16 violations. No measured cases enter the denominator.

## Reproduce from the repository root

Run after installing the locked dependencies. The runner rewrites these fixtures and records fresh wall times.

```sh
node_modules/.bin/esbuild scripts/run-planted.mts --bundle --platform=node --format=esm --outfile=/tmp/planted24.mjs
node /tmp/planted24.mjs
node_modules/.bin/vitest run tests/lane3-planted.test.ts
```
