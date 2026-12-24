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
| Estimated medicine-cabinet framing | rejected | 19 | 0 | 0 | 19 |
| Baseline measured JobInput framing | rejected | 22 | 0 | 0 | 17 |

For the estimated medicine-cabinet sidecar, the current 19 violations split into:

| Finding | Count | Interpretation |
| --- | ---: | --- |
| pipe clearance | 3 | Possible physical conflicts between non-connected pipes in the guessed toilet/lavatory layout |
| fitting clearance | 2 | Possible physical conflicts between guessed fitting envelopes and non-connected pipes |
| framing collision | 6 | Four shower/joist crossings and two schematic vent-lateral/stud crossings |
| framing clearance | 8 | Close clearances in the estimated wall/floor geometry |

The seven pipe/fitting clearance findings are overlaps in guessed geometry, not missing declarations. The washer and lavatory now have separate drops and underfloor routes, and their direct overlap is gone. The lavatory run at x=50.75 is clear of the fixed main. Three pipe findings remain between that run and the toilet branch: `drain.fixture-2.segment-4/drain.fixture-1.segment-6` is -1.169 in; the branch approach pairs are -0.255 in and -0.437 in. Two fitting findings remain: a toilet elbow against the washer branch (-0.123 in), and a toilet elbow against the lavatory approach (-0.505 in). These are possible physical conflicts in the guessed topology. The checker reports every pair and measured clearance in the JSON. Existing floor-outlet drops, wall drops, plate bores, and both dry-rise subfloor penetrations are declared.

The shower still crosses joist-6 near (y=-3.54, z=46.07), joist-5 near (y=-4.85, z=78.06), and joist-4 near y=-6.85 in around z=115; the bent route yields two findings at joist-4. These crossings are away from the existing z=30 holes and remain possible conflicts. The other two framing collisions are `vent-lateral.fixture-3/stud-3` and `vent-lateral.fixture-1/estimated-vanity-opening-left`. The diagonal laterals do not clear those members; they are unresolved placeholder geometry. To replace them with a measured header, we need its world-coordinate centerline elevation and depth, the point-by-point route from each takeoff to the stack, and the stud crossing coordinates plus bore centers/diameters (or the bays the header avoids). The eight close-clearance findings concern the estimated wall drops, subfloor route, and vanity opening. The baseline run adds two stud-5 hits, two opening-reference findings, and one sister-geometry finding because it lacks the estimated cabinet framing.

The sidecar run has nine steep-horizontal-drain amber warnings and ten priced physical-modification notices: two stud-sister openings, two wall-drop subfloor bores, two plate bores, and two dry-rise subfloor openings (sister openings count individually). The baseline has nine steep-drain and eight physical-modification warnings. There is no finding that establishes a code-rule disagreement with the built job. No minimum-grade, port-axis, wye-angle, dry-vent-rise, out-of-floor, `needsReview`, or unsupported finding remains. This estimate still fails the independent checker; it is not a route pass or an infeasibility proof.

This artifact has no yellow change modeled. The shower crossings remain in the estimate, and the route has no verified clearance solution. The reports do not show that a soffit, wall bump-out, reinforced oversized hole, or other field change would fix the installation; that needs a separate sized proposal and checker run.

The side and top drawings use two finding columns sized to fit the list. The side view marks the shower crossing of the hole-2 joist plane at y=-3.536 in, z=46.07 in. The top view uses the orange shower route and legend without adding overlapping duplicate pipe labels. It no longer displays the unrelated straight-through-hole-chain bound.

`hand-built-route.json` remains a different artifact: it is router-generated candidate 1835 retained as a reproducible checker diagnostic, not the as-built trial. Its checker findings must not be attributed to the installation.

## Direct checker result for candidate 1835

The saved candidate JSON was run through `scripts/check-lane3-network.mts`. The independent checker returned **rejected** with 37 violations, 6 `needsReview` findings, and 0 `unsupportedRules`. These findings should be separated from claims about the installation:

- **Network-writing/materialization defects:** 3 wye branch-angle findings and 6 elbow-port-axis findings describe invalid geometry in this saved candidate; they do not prove Thomas installed those malformed fittings. One site-framing-data finding is also a malformed proposed-site/materialization issue.
- **Possible physical conflicts in the candidate model:** 14 pipe-clearance findings, 12 fitting-clearance findings, and one stud-sister-overlap finding flag the candidate’s constructed envelopes. Because candidate 1835 is not an as-built network, these are not established physical conflicts in the bathroom.
- **Model/rule review:** 6 wet-vent-eligibility findings are `needsReview`, not hard violations. This candidate has a dry washer branch, so it has no unsupported washer-on-wet-vent rule.

The checker result is not a pass and says nothing conclusive about the true installation until a measured as-built network is available.

## Candidate family change since 616f92a

The hole-chain builder was changed so crossing points are placed on the actual branch line rather than independently projected onto a nominal hole line. It was also enabled in every relevant search stage, instead of only the default/coarse bundled stages. The bounded run still does not establish a checker-accepted measured route.
