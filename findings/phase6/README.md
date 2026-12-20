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

`as-built-estimated-route.json` is an independent, photo-inspired network made from the measured fixture outlets, fixed main, and 16-inch framing. Its shower branch runs beside the main and jogs into an angled wye later; it does not use the hole-2/3/4 chain. It includes the low wall drain routes and a 2-inch toilet air branch. Every invented coordinate is marked in the JSON `estimates` section and described in `as-built-evidence.md`. It does not reuse candidate 1835 geometry.

The direct checker report is `as-built-estimated-route-report.json`. It returns **rejected** with 71 violations, 0 `needsReview`, and 0 unsupported rules:

| Finding group | Count | Classification |
| --- | ---: | --- |
| pipe clearance | 23 | Possible physical pipe-to-pipe conflicts in the estimated layout |
| fitting clearance | 18 | Possible fitting/pipe envelope conflicts in the estimated layout |
| framing collision | 25 | Possible framing conflicts; several are wall runs with no declared bore centers |
| framing clearance | 5 | Possible close framing clearances in estimated routes |
| direct port/axis/wye/grade/vent validation findings | 0 | No network-writing defects of these kinds in this trial |

There are no `out-of-floor route`, minimum-grade, port-axis, wye-angle, or dry-vent-rise findings. The pipe/fitting and framing findings are not confirmed defects in the actual bathroom: the route is estimated, and the wall photo shows low pipe runs through studs while the precise bore positions and diameters are not available. The checker is evaluating the supplied geometry as written; it does not infer hidden stud holes or exact local reframe dimensions.

The remaining model uncertainty is concrete: exact junction/fitting centers, the shower trap and jog positions, wall drain/stud bore coordinates and sizes, local vanity opening/header/cripple geometry, and vent takeoff/header heights. The two photos do not identify every open branch by fixture. See `as-built-evidence.md` for the complete list.

`hand-built-route.json` remains a different artifact: it is router-generated candidate 1835 retained as a reproducible checker diagnostic, not the as-built trial. Its checker findings must not be attributed to the installation.

## Direct checker result for candidate 1835

The saved candidate JSON was run through `scripts/check-lane3-network.mts`. The independent checker returned **rejected** with 37 violations, 6 `needsReview` findings, and 0 `unsupportedRules`. These findings should be separated from claims about the installation:

- **Network-writing/materialization defects:** 3 wye branch-angle findings and 6 elbow-port-axis findings describe invalid geometry in this saved candidate; they do not prove Thomas installed those malformed fittings. One site-framing-data finding is also a malformed proposed-site/materialization issue.
- **Possible physical conflicts in the candidate model:** 14 pipe-clearance findings, 12 fitting-clearance findings, and one stud-sister-overlap finding flag the candidate’s constructed envelopes. Because candidate 1835 is not an as-built network, these are not established physical conflicts in the bathroom.
- **Model/rule review:** 6 wet-vent-eligibility findings are `needsReview`, not hard violations. This candidate has a dry washer branch, so it has no unsupported washer-on-wet-vent rule.

The checker result is not a pass and says nothing conclusive about the true installation until a measured as-built network is available.

## Candidate family change since 616f92a

The hole-chain builder was changed so crossing points are placed on the actual branch line rather than independently projected onto a nominal hole line. It was also enabled in every relevant search stage, instead of only the default/coarse bundled stages. The bounded run still does not establish a checker-accepted measured route.
