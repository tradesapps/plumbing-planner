# Phase 6 measured bathroom rejection diagnostic

`rejected-candidates.json` records the bounded run generated at source head `616f92ac26b5ad5c45dccdf160d1caf4c1ec9dde`, with `maxBoxes=1000` per outlet variant. It is a diagnostic cap, not the 100,000-box default. The result is `budget_exhausted`: 3,000 boxes examined (1,584 coarse and 1,416 refined), 2,538 ranges pruned, and 1,920 distinct concrete candidates materialized and rejected. There were 2,244 checker invocations including repeated checks across stages. No infeasibility claim follows from this run.

The candidate-level rejection counts below count each of the 1,920 candidates at most once per rule:

| Checker rule | Candidate count |
| --- | ---: |
| wye branch angle | 1,920 |
| pipe clearance | 1,920 |
| fitting clearance | 1,920 |
| framing collision | 1,920 |
| framing clearance | 1,276 |
| wet-vent eligibility | 1,758 |
| unsupported rule | 1,449 |
| elbow port axes | 712 |

All 1,920 were direct/parallel approaches that had a wye branch-angle finding and no intermediate branch elbow for that finding. The five current top/side pairs are candidates **1980, 1942, 1965, 1988, and 826** (in that order), with 48, 49, 49, 49, and 50 distinct findings. The two views in each pair show the same saved candidate. Candidate 1980 is the first selected candidate; 826 is the fifth.

The side view marks the shower pipe’s actual crossing of the hole-2 joist plane. For these five candidates the straight shower arm crosses near `y=-5.095 in, z=38.57 in`; the hole-2 center is at `z=30 in`, so none of these arms uses hole-2. The `-4.45693 in` versus `-4.60417 in` comparison is retained only as the separate straight-through-hole-chain bound, not as a measurement of these candidates.

`new-family-best-top.svg` and `new-family-best-side.svg` show new-family candidate 1835, a separate visual diagnostic. The `hole-chain-parallel-main` family generated 820 rejected candidates under this run’s cap: 36 fixed-outlet bundled Tier 1 coarse, 640 fixed-outlet single-change, and 72 for each of the two shifted-vanity variants (36 bundled plus 36 single-change). Candidate 1835 came from this family and is not an as-built route.

## Estimated as-built trial

`as-built-estimated-route.json` is a separately authored, photo-inspired network using measured fixture outlets, the fixed main, and measured baseline framing. Its shower branch runs beside the main and jogs into a later angled wye. It keeps the shower and uses 2-inch air only on the toilet branch. It does not reuse candidate 1835 geometry.

The medicine-cabinet change comes from Thomas's clarification: the wall was modified so there is no stud centered over the vanity. The trial estimates studs at x=56 and x=72 around the opening; those local centers and the opening width are not measured. All invented positions are marked in the JSON `estimates` object and explained in `as-built-evidence.md`.

This rerun also fixes network-writing omissions from the first estimate. The WC and shower drops now reference their existing floor-outlet openings. Wall drain routes declare priced estimated stud-sister bores, subfloor bores, and bottom-plate bores. The washer and lavatory use separate wall runs and drops. These proposed openings and changes are estimates, not claims about what Thomas installed.

### Checker breakdown

The sidecar framing report is `as-built-estimated-route-report.json`; the baseline comparison is `as-built-estimated-route-baseline-report.json`. Both use the unchanged checker.

| Framing used | Status | Violations | Needs review | Unsupported | Warnings |
| --- | --- | ---: | ---: | ---: | ---: |
| Estimated medicine-cabinet framing | rejected | 44 | 0 | 0 | 16 |
| Baseline measured JobInput framing | rejected | 47 | 0 | 0 | 14 |

For the sidecar framing, the current 44 violations split into:

| Finding | Count | Interpretation |
| --- | ---: | --- |
| pipe clearance | 14 | Network-writing defects: non-connected pipes collide in the estimated geometry |
| fitting clearance | 5 | Network-writing defects: estimated fitting envelopes collide with non-connected pipes |
| framing collision | 18 | 16 are estimated joist/subfloor crossings; 2 are vent-lateral/stud crossings with no declared bore |
| framing clearance | 7 | Possible close clearances in estimated wall/floor routes |

The 19 pipe/fitting clearance violations are defects of the authored estimate as written. Two more writing defects are the vent lateral pipes that cross stud framing without declared bores. The floor-outlet pipes and the two estimated wall-drop routes do now declare the openings they use.

The remaining 16 framing-collision findings are joist/subfloor crossings in this estimated geometry. The shower branch crosses joist-6 at about y=-3.536 in, z=46.07 in, joist-5 near y=-4.85 in, z=78.06 in, and joist-4 near y=-6.85 in, z=115 in. These are away from the z=30 existing holes and would be physical conflicts for this route if the positions are right; new joist bores are denied. The 7 framing-clearance findings are possible close clearances in the estimated wall/floor routes. The baseline run adds two stud-5 hits on the vanity outlet path and opening-reference/sister-geometry findings because the estimated cabinet framing is absent there.

This rerun has eight steep-horizontal-drain amber warnings (the previous draft had nine; separating the low wall routes removed one). The other sidecar warnings are eight priced physical-modification notices for proposed bores/sistering. There is no checker finding that establishes a rule disagreement with the built job; the remaining disagreements are geometric modeling assumptions, chiefly the guessed vent-header route and unmeasured openings. No minimum-grade, port-axis, wye-angle, dry-vent-rise, out-of-floor, `needsReview`, or unsupported finding remains. The estimated network still fails the independent checker; this is not a route pass or an infeasibility proof.

The side and top drawings use two finding columns sized to fit the list. The side view marks the shower crossing of the hole-2 joist plane at y=-3.536 in, z=46.07 in. It no longer displays the unrelated straight-through-hole-chain bound.

`hand-built-route.json` remains a different artifact: it is router-generated candidate 1835 retained as a reproducible checker diagnostic, not the as-built trial. Its checker findings must not be attributed to the installation.

## Direct checker result for candidate 1835

The saved candidate JSON was run through `scripts/check-lane3-network.mts`. The independent checker returned **rejected** with 37 violations, 6 `needsReview` findings, and 0 `unsupportedRules`. These findings should be separated from claims about the installation:

- **Network-writing/materialization defects:** 3 wye branch-angle findings and 6 elbow-port-axis findings describe invalid geometry in this saved candidate; they do not prove Thomas installed those malformed fittings. One site-framing-data finding is also a malformed proposed-site/materialization issue.
- **Possible physical conflicts in the candidate model:** 14 pipe-clearance findings, 12 fitting-clearance findings, and one stud-sister-overlap finding flag the candidate’s constructed envelopes. Because candidate 1835 is not an as-built network, these are not established physical conflicts in the bathroom.
- **Model/rule review:** 6 wet-vent-eligibility findings are `needsReview`, not hard violations. This candidate has a dry washer branch, so it has no unsupported washer-on-wet-vent rule.

The checker result is not a pass and says nothing conclusive about the true installation until a measured as-built network is available.

## Candidate family change since 616f92a

The hole-chain builder was changed so crossing points are placed on the actual branch line rather than independently projected onto a nominal hole line. It was also enabled in every relevant search stage, instead of only the default/coarse bundled stages. The bounded run still does not establish a checker-accepted measured route.
