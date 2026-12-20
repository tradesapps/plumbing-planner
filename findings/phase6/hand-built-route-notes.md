# Estimated shower route checker review

`hand-built-route.json` is a static, reviewable reconstruction of the intended route family: the shower leaves its floor outlet, crosses the existing hole-2/3/4 joists (with priced hole moves), runs alongside the fixed main, then turns into a downstream wye. Coordinates are estimates, not measurements from the unscaled dry-fit photo. The saved main endpoints remain `(54, -6, 72)` and `(54, -9, 216)`. The toilet air branch remains 2 inches; washer and shower air branches default to 1.5 inches.

It was transcribed from new-family candidate 1835 at source head `616f92ac26b5ad5c45dccdf160d1caf4c1ec9dde`. Its shower path is: outlet `(96, 0, 30)`; existing hole-2 at `(91, -4.260254, 30)` after a 0.989746-inch move; hole-3 at `(75, -4.593587, 30)` after a 0.656413-inch move; hole-4 at `(59, -4.926921, 30)` after a 0.323079-inch move; in-bay lane `x=50.8125`; downstream join at `(54, -6.625, 102)`. The main points remain on the authored run.

Run it with:

```sh
npx vite-node scripts/check-lane3-network.mts findings/phase6/hand-built-route.json findings/phase6/hand-built-route
```

The independent checker returns **rejected**: 37 violations, 6 `needsReview` findings, and 0 `unsupportedRules`.

| Finding | Count | Interpretation |
| --- | ---: | --- |
| `wye branch angle` | 3 | The current synthesized fixture junctions are at 0°, 24.65°, and 19.84°, rather than the checker’s approximately 45° fitting geometry. This is a candidate/model geometry defect, not evidence that Thomas’s photographed fittings have those angles. |
| `elbow port axes` | 6 | Six shower-chain elbow port axes are reversed/straight-through in the generated network. This is a router network-construction defect. |
| `pipe clearance` | 14 | The checker finds overlapping outside-diameter envelopes, including the two wall fixture runs and branch/main conflicts. These are physical conflicts if the modeled segments and sizes are accurate; the checker’s cylindrical-envelope model can also conservatively flag fitting-adjacent layouts. |
| `fitting clearance` | 12 | Non-connected fitting envelopes overlap pipe/fitting envelopes. Treat as unresolved physical-clearance conflicts under the checker’s conservative body model. |
| `stud sister overlap` | 1 | The proposed sister for `wall-run.fixture-3` overlaps framing. This modification geometry is invalid as modeled. |
| `site framing data` | 1 | The saved proposed site has duplicate or malformed member/opening geometry. This is an input/materialization defect, not a plumbing-code result. |
| `wet-vent eligibility` | 6 review findings | The lavatory and shower wet-vent topology needs adopted-code review. These are not hard violations. |
| unsupported rules | 0 | The washer is dry-vented in this reconstruction, so its discharge does not pass through a wet-vented section and the unverified washer-on-wet-vent clause is not invoked. |

This check does **not** show a legal measured-bathroom route. The search still has no candidate accepted by `checkPortNetwork`; the static route is evidence for the checker’s exact response and for the current construction/model defects. It is not an infeasibility proof or an as-built claim.

## Bounded rejection diagnostic

`rejected-candidates.json` was generated at `616f92ac26b5ad5c45dccdf160d1caf4c1ec9dde` with `LANE3_DIAGNOSTIC_BOXES=1000`, i.e. 1,000 boxes per input variant (3,000 total). It exhausted that diagnostic cap: 1,920 concrete candidates, all rejected; 2,244 checker invocations including the refinement/variant pass. The 100,000-box application default was not used because this bounded diagnostic already takes several minutes at 1,000 per variant; extrapolating that run to 100,000 per variant would turn a drawing refresh into a multi-hour diagnostic. This is a budget-limited result, not infeasibility.

The new `hole-chain-parallel-main` family built 820 rejected candidates before that cap:

| Stage | Candidates | Rule findings (candidate counts) |
| --- | ---: | --- |
| Fixed outlets, Tier 1 bundled coarse | 36 | wye angle 36; elbow axes 36; pipe clearance 36; fitting clearance 36; stud-sister overlap 36; site framing data 36; wet-vent eligibility 36; unsupported washer rule 29 |
| Fixed outlets, Tier 1 single change | 640 | wye angle 640; elbow axes 640; pipe clearance 640; fitting clearance 640; framing collision 640; framing clearance 416; wet-vent eligibility 640; unsupported washer rule 513 |
| Vanity shifted -2.188 in, bundled coarse | 36 | same 36-count rules as fixed bundled coarse; unsupported washer rule 29 |
| Vanity shifted -2.188 in, single change | 36 | wye angle, elbow axes, pipe clearance, fitting clearance, framing collision and wet-vent eligibility 36 each; unsupported washer rule 29 |
| Vanity shifted +2.188 in, bundled coarse | 36 | same 36-count rules as fixed bundled coarse; unsupported washer rule 29 |
| Vanity shifted +2.188 in, single change | 36 | wye angle, elbow axes, pipe clearance, fitting clearance, framing collision and wet-vent eligibility 36 each; unsupported washer rule 29 |

These are per-rule candidate counts, so one route can appear in several rule totals. Candidate 1835 is the best-family drawing (43 distinct findings). The saved router-generated route still has construction defects; the direct checker script does not patch them.
