# Main wye ranges and fit review

## Ordered coarse intervals and coupled coverage

**Hold merge.** The default measured job across three vanity positions went from 27,367,095 to 7,156,095 pending units (−73.85%). A pending unit is one unopened coarse combination or one unvisited point in an opened cell. An unopened combination can represent many points. The reduction does not measure runtime or establish a global optimum.

### Where the remaining work is

| Main stations and wall drops | Unopened at 297cb32 | Unopened now | Pending points at 297cb32 | Pending points now |
| --- | ---: | ---: | ---: | ---: |
| Four wyes, two independent wall drops | 23,961,600 | 3,833,856 | 0 | 0 |
| Four wyes, both drops pinned | 93,597 | 14,973 | 2,998,800 | 2,998,800 |
| Three wyes, shared crossing | 1,968 | 744 | 242,556 | 242,556 |
| Two wyes, bathroom collector | 87 | 54 | 68,487 | 65,112 |
| **Total** | **24,057,252** | **3,849,627** | **3,309,843** | **3,306,468** |

For each vanity position, 48 four-wye topologies carry independent lavatory and washer drop ranges. After the original floor filter, 28 have 6 × 5 × 5 × 4 station cells and 20 have 6 × 6 × 5 × 4. Each is multiplied by 16 × 16 drop choices. The two new checks leave 104 combinations of station cells per topology before the drops. Another 48 topologies have pinned drops, so the same 104 combinations occur only once each. The first pinned cell alone still has 999,600 outstanding point tuples per vanity position.

### Proof and accounting

Follow flow order. For each station, take the larger of its cell minimum and the preceding earliest position plus the projected minimum gap. If that lower bound exceeds the cell maximum, no placement of the upstream fittings can help. Otherwise repeat the floor and fall tests on the remaining interval. The first failure accounts for every possible suffix and every independent wall drop exactly once. Prefixes that reach the same lower bound have identical continuations, so the counter can combine them. The fitter still receives the original intervals, including exact contact and off-grid choices.

| Coarse proof, first failure | Combinations excluded |
| --- | ---: |
| Original floor test on each axis | 346,039,338 |
| Ordered wye spacing | 18,418,860 |
| Floor after propagating upstream gaps | 1,788,798 |
| Branch fall or wall-drop clearance | 0 |

The two floor rows sum to `coarseExcluded.framedFloor` (347,828,136). Spacing appears in `coarseStationOrderPruned`. Looking at spacing alone would remove 19,282,404 combinations. Of these, 863,544 now fail an earlier floor check in flow order. Rechecking the floor therefore removes another 925,254 beyond spacing alone. A takeoff can precede the main wye, so the entire branch length cannot be used as a trap-arm cutoff.

Of 20,207,658 newly excluded combinations, 33 were already pruned on visits at 297cb32. The search now visits 75 coarse boxes instead of 108. The 15,164,316 refined exclusions are unchanged (2,904 floor and 15,161,412 spacing). The additional 3,375 refined visits reconcile the pending count exactly.

### Wider quarter-inch comparison

Each vanity position retains the old completed cells before spending up to one additional 48 × 48 grid of spacing savings. The additional cell spans WC stations 30.62356–42.62356″ and washer stations 37.24713–49.24713″ from z = 72″. All 1,128 compatible pairs were checked per position, up from three samples. Across the three positions, 18 cells were completed and 27 sampled, compared with 15 and 30. Refined visits rose from 19,941 to 23,316, including 22,140 coupled visits.

### Selection and next step

The default probe checked 47,148 networks in 810 seconds with concurrent tests. The independent checker rejected 23,628 and returned `needs_review` for 23,520. Of the 15,680 candidates with no fitting blockers and finite gaps, the best minimum gap was 0.17945″ and the fewest recorded modifications was 11. The selected route achieved both. A lower score of 3141.78236 left effectively zero gap (1.76 × 10⁻¹⁰″). The nearby z = 85.50″ washer option scored 3141.79750 with only 0.00144″ between hubs. Neither improves the fit-first ranking.

The [saved network](shared-drain-route.json) matched byte for byte. It remains **yellow Tier 1**, score 3141.80500, with the WC at z = 78.875″ and washer at z = 85.75″. Independent reload returned `needs_review`, 0 violations, 0 unsupported rules, 11 wet-vent eligibility findings and 14 modification warnings. The six shared 2″ pipes remain drains with supplemental vent markers. The 11 modification records and 14 warnings count different things. Construction approval remains open.

**Recommendation — start Priority 3 for the alternatives actually checked.** The four-wye families account for 6,847,629 pending units. Another pass on wye spacing alone cannot resolve the interaction between wall drops, takeoffs and framing. Compare distinct options by margin, cost and physical changes with `stationSweepScope: local`, `stationSweepStatus: unresolved` and `optimizationComplete: false` visible. Keep the remaining positions available for future work. The 27 sampled cells still contain unswept pairs. The rolled wye, provisional lavatory dry leg, field checks and Thomas’s terminal decision remain open.

Use the probe and reload commands below with fresh output paths. The probe reports the minimum modification count and cheapest gap in `comparison`, plus `roomiest` and `nearContact`. A separate comparison with unfiltered enumeration on 240 seeded two-to-four-wye chains retained all 13,789 eligible points with no duplicates.

## Earlier framed-floor and branch reach bounds at 297cb32

**Hold merge. Yellow Tier 1, local and unresolved.** The wider search reduced pending work by 92.67% and retained the [same four-fixture route](shared-drain-route.json) byte for byte. Its score remains 3141.80500. The WC wye is at z = 78.875″ and the washer at z = 85.75″. The tightest known gap is 0.17945″ at the lavatory return. Reloading independently returned `needs_review`, 0 violations, 0 unsupported rules, 11 wet-vent eligibility findings and 14 modification warnings. The six shared 2″ pipes still save as drains with `supplementalVent: true`.

| Measured default, three vanity positions | 925e65e | Wider search |
| --- | ---: | ---: |
| Coarse combinations excluded before visits | 0 | 346,039,338 |
| coarseBoxes | 381 | 108 |
| rangesPruned during visits | 852 | 33 |
| stationIntervalsPruned | 2,904 | 2,892 |
| stationPointsPruned | 15,161,442 | 15,164,316 |
| refinedBoxes | 14,178 | 19,941 |
| coupledBoxes | 13,383 | 18,900 |
| Fully refined / sampled cells | 12 / 33 | 15 / 30 |
| candidateRoutes | 27,780 | 40,398 |
| Rejected / needs_review | 13,944 / 13,836 | 20,253 / 20,145 |
| unresolvedBoxes | 373,414,797 | 27,367,095 |
| Elapsed seconds | 414 | 566 |

Both measured probes overlapped with other tests. The wider run sent 12,618 more networks to the checker and took 152 more seconds. No better route was found in the expanded comparison. The result remains `stationSweepScope: local`, `stationSweepStatus: unresolved`, `optimizationComplete: false`.

### Where the work went

* The floor proof excluded 346,039,338 whole coarse combinations and 2,904 refined tuples before visits. The grade and wall-clearance proofs each excluded zero additional combinations on this job. The tests exercise each separately. Each exclusion is attributed to the first failing axis.
* Wye spacing then excluded 15,161,412 refined tuples across 2,892 predecessor intervals. Adding the 2,904 floor exclusions gives `stationPointsPruned`. Thirty tuples previously counted under spacing now fail the floor proof first. All 33 remaining visited prunes are coarse. The smaller `rangesPruned` count reflects work skipped before visits.
* Pending units mix unopened coarse combinations and unresolved points in opened cells. The decrease of 346,047,702 equals 346,039,338 coarse exclusions plus 2,874 additional refined exclusions plus 5,490 additional visits across both resolutions.
* For each vanity position, the search spent up to one additional 48 × 48 grid of coarse savings on coupled refinement. It completed the cell spanning WC stations 42.62356–54.62356″ and washer stations 61.24713–73.24713″, measured from z = 72″. The washer is limited to station 72″ by the floor. That leaves 48 × 44 = 2,112 pairs in this cell, previously sampled at nine points. Each position now has five completed cells and ten sampled cells.

### Why these intervals can be skipped

The filter runs on each original coarse station interval before taking the product of stations and wall drops. In a surviving cell it repeats the same tests on each assigned ¼″ coordinate, endpoint and off-grid hint. The filter leaves the original grid origin and boundary ownership intact.

* **Framed floor.** A station’s world coordinate along the joists is affine in the station on the fixed main. Both extremes must lie beyond the same floor edge to reject a cell. Here the main continues to z = 216″ but an in-floor wye must lie at or before z = 144″. The terminal stays fixed. The yellow bump-out stage retains end runs. When the floor extends past a joist end, a regular floor escape can change its station, so the filter defers that floor check to the builder.
* **Available fall.** Start at the highest permitted branch elevation. For floor outlets, reserve the builder’s minimum vertical drop. Use the distance between the plan rectangles enclosing the source and the entire station interval as a lower bound on horizontal travel. Even the lowest main elevation must be reachable at ¼″ per foot. Combining independently favorable extremes may admit extra candidates. It cannot exclude an actual fit.
* **Wall drop clearance.** When the wall drop has to clear the subfloor, its centerline can be no higher than the underside less the pipe radius and specified clearance. Use the full span of the declared wall-drop ranges for the distance bound. Without explicit limits on a station-dependent drop, defer to the builder.

The proof allows 0.00001″ of slack on the station endpoints and comparisons. It preserves exact contact. A vent takeoff can precede the main junction, so a distance to the wye cannot by itself prove a trap-arm length failure.

### Reproduce the comparison

Use fresh paths for the generated files. The first command reports per-proof exclusions in the aggregate and per-stage stats. The second reloads the saved network independently.

```sh
npx vite-node scripts/probe-lane3-branches.mts --default --save-route=/tmp/reach-route.json
npx vite-node scripts/check-lane3-network.mts /tmp/reach-route.json /tmp/reach-check
cmp /tmp/reach-route.json findings/phase6/shared-drain-route.json
npx vitest run tests/lane3-station-reach.test.ts tests/lane3-station-pruning.test.ts
```

## Earlier fixed-main interval pruning at 925e65e

**Hold merge. Yellow Tier 1, local and unresolved.** The wider search chose the same [four-fixture route](shared-drain-route.json) as `d152a2c`, byte for byte. It scored 3141.80500 with the WC at z = 78.875 and washer at z = 85.75. The tightest known gap remains 0.17945 inches at the lavatory return. Independent recheck returned `needs_review` with 0 violations, 0 unsupported rules, 11 wet-vent eligibility findings and 14 modification warnings. All six shared 2″ segments remain drains with `supplementalVent: true`. See [vent sizing and field checks](vent-sizing.md).

| Default across three vanity positions | d152a2c | With interval pruning |
| --- | ---: | ---: |
| rangesPruned (visited boxes) | 7,749 | 852 |
| coarseBoxes | 381 | 381 |
| refinedBoxes | 14,871 | 14,178 |
| coupledBoxes | 14,034 | 13,383 |
| Coupled points outside initial cells | 6,831 | 9,852 |
| Fully refined / sampled cells | 6 / 51 | 12 / 33 |
| candidateRoutes | 15,372 | 27,780 |
| Rejected / needs_review | 7,740 / 7,632 | 13,944 / 13,836 |
| unresolvedBoxes | 388,575,546 | 373,414,797 |
| Elapsed seconds | 192 | 414 |

The baseline log already counted 7,749 proof rejections across the three outlet positions. The zero count applied to Tier 0. The new `rangesPruned` includes 306 whole coarse cells and 546 individual points. Separately, the station prefilter excluded 2,904 predecessor intervals covering 15,161,442 grid combinations **before** visits. That includes queued cells beyond the winning topology. The work totals reconcile exactly. Adding the 14,178 visits, 373,414,797 pending units and 15,161,442 exclusions gives the previous 14,871 visits plus 388,575,546 pending units.

The search now checks 12,408 more networks with 693 fewer point visits. The elapsed time increased. The new run overlapped with tests, which limits the timing comparison. The search returns `stationSweepScope: local`, `stationSweepStatus: unresolved` and `optimizationComplete: false`. Other positions may still yield a better route.

### How the interval proof works

For consecutive fixed-main wyes, let `g` be the sum of the upstream wye’s downstream run leg and the downstream wye’s upstream run leg, projected onto the main’s horizontal axis. The measured pair requires 6.62356 inches. A downstream station `v` can only follow an upstream station `u` if `v ≥ u + g`, subject to the builder’s tolerance. The prefilter subtracts twice the station tolerance from the gap and retains equality. Missing fitting dimensions contribute zero. It applies only to the ordered main wyes, leaving the branch fittings and the coarse builder’s off-grid choices intact.

For each downstream coordinate, the counter sums the reachable upstream prefixes that satisfy the gap. It multiplies the final sum by the independent drop choices. This counts a tuple with multiple hub overlaps only once in the excluded total. During enumeration, the builder skips directly to the first downstream position that fits. Both passes use the same lattice, hints and endpoint ownership. No rejection at a midpoint eliminates a range.

For each vanity position, the first two cells previously used 2,500 and 2,304 point visits. The surviving grids require 1,249 and 1,128, freeing 2,427 visits. The search spends 2,256 on two farther cells, 1,128 each. The intervals below use horizontal inches from world z = 72. Every surviving point in each listed cell received the remaining checks.

| Newly completed cell | WC station | Washer station |
| --- | ---: | ---: |
| Fourth diagonal cell | 42.62356–54.62356 | 49.24713–61.24713 |
| Fifth diagonal cell | 54.62356–66.62356 | 61.24713–73.24713 |

Four additional cells per position have no ordered grid pair after boundary ownership. They contribute no visited points. The remaining eleven cells per position are sampled. Unopened cells count once each in `unresolvedBoxes`, while opened cells contribute their unvisited, unproved lattice tuples. This mixed work count cannot establish the number of possible routes.

The regression tests in `tests/lane3-station-pruning.test.ts` compare surviving pairs and three-wye tuples with exhaustive enumeration, including exact contact, off-grid hints and an independent drop. A separate budget case checks both unopened cells and a cheaper pair outside the original two cells.

## Earlier comparison at 62c5578 before common vent resizing

**Hold merge. Both options are yellow and need review.** The wider default search retains the washer wye at z = 85.75. Moving it ¼ inch downstream from the near-contact sample gives the two wye hubs 0.25149 inches of separation instead of 0.00144. The cost score increases by 0.00750. Neither option establishes field fit or wet-vent eligibility.

## Measured four-fixture search

The fixed main runs from (54, −6, 72) to (54, −9, 216). Stations below are horizontal inches from the start, so world z = 72 + station and world y = −6 − station / 48. All centers and gaps are in inches.

| Option | WC station | Washer station | Washer world y / z | Gap between wye hubs | Minimum known gap across pipes | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Near-contact neighbor | 6.875 | 13.50 | −6.28125 / 85.50 | 0.00144 | 0.00144 | 3141.81189 |
| Returned for review | 6.875 | 13.75 | −6.28646 / 85.75 | 0.25149 | 0.17945 | 3141.81939 |

Within the same construction and yellow review status, the search favors the largest minimum gap across straight pieces until that minimum reaches ¼ inch. Cost breaks ties. This is a ranking preference. It leaves prices, the checker and the wet-vent decision unchanged. A missing fitting dimension cannot establish a usable gap.

The selected center-to-center span is 6.87649 along the grade. Subtracting the WC wye downstream leg (1.625) and the washer wye upstream leg (5) leaves 0.25149 between the hubs. Socket insertion brings the cut length to 3.25149. In the cheaper sample the cut length is 3.00144 but only 0.00144 is exposed. The lavatory return now limits the selected layout at 0.17945.

| Main wye | Ordered main range | Range with other selected wye fixed | Selected world point |
| --- | --- | --- | --- |
| WC | 6.62356–136.56411 | 6.62356–7.12644 | (54, −6.14323, 78.875) |
| Washer | 13.24713–143.18768 | 13.49856–143.18768 | (54, −6.28646, 85.75) |

These ranges reserve only the fitting run legs and the order on the main. The limits are correlated. For example, the washer cannot sit at 13.25 while the WC stays at 6.875. A branch still needs a valid approach, sufficient grade, an allowed floor crossing and an independent check. The ordinary in-floor builder declines junctions beyond the framed floor even though the existing main continues past z = 144.

Both main wyes branch right looking downstream. The lavatory and shower wyes sit at (68.8125, −4.9480, 40.75) and (49, −5.3996, 45.25) and branch right and left respectively. All four turns are 45° in plan. All four geometric rolls are +0.49431° from horizontal on the branch side, measured around the graded run axis. That small angle comes from grade. No additional rolled fitting assembly was selected.

| Other short pieces | Exposed pipe | Review band |
| --- | ---: | --- |
| Main lead | 0.25149 | Close |
| Shared return | 0.20909 | Tight |
| WC return | 0.32260 | Close |
| Lavatory return | 0.17945 | Tight |
| First shower arm | 0.40809 | Close |
| Second shower arm | 0.18267 | Tight |
| Vent stack lead | 0.25000 | Close |
| Vent stack jog | 0.22487 | Tight |

The review bands flag overlap below zero, near contact below 1/16, tight below ¼ and close below ½. They are heuristics. Unknown dimensions remain unknown. Actual fitting envelopes, installation tolerances and access still need verification, including the WC sweep below the floor. The two vent takeoffs use tee envelopes.

The [previous collector](bathroom-collector.md) shows the same branch arrangement but its washer joined at z = 90.875. The new selection keeps the vanity shift of +2.1875, the plate and subfloor openings, stud work and three moved existing holes. At x = 91, 75 and 59, holes 2, 3 and 4 move from (y, z) = (−5.25, 30) to (−4.48573, 40.75), (−4.81906, 40.75) and (−5.15240, 40.75) respectively. No new joist bore is proposed. The WC and shower still depend on the wet path via the lavatory, with the washer downstream.

## Earlier coverage and reproduction

**Local result, unresolved.** The default two-station pass evaluated 381 coarse boxes and 14,871 refined points. The selected four-fixture network was byte-for-byte identical to the saved selection at `45a94c4`. Independent recheck returned 0 violations, 0 unsupported rules, 11 wet-vent eligibility advisories and 13 physical-modification warnings.

| Across three vanity positions | At `45a94c4` | Wider local pass |
| --- | ---: | ---: |
| Station cells fully refined | 3 | 6 |
| Additional cells sampled on the final grid | 0 | 51 |
| Coupled grid points visited | 7,203 | 14,034 |
| Coupled points outside each initial winning cell | 0 | 6,831 |
| Networks checked | 7,758 | 15,372 |
| Rejected | 3,933 | 7,740 |
| Yellow review outcomes | 3,825 | 7,632 |
| Screened unconditionally | 0 | 0 |

For each vanity position, the winning topology has two free main stations. The search opened all 11 × 11 coarse station combinations for that topology, including cells where both wyes move. Six other coarse probes brought the count to 127 per position. For a shared crossing, only the wyes on the main enter the ordered run-leg calculation. A whole cell can be ruled out if those legs cannot fit or a junction lies beyond the framed run for its entire projected interval. The latter check uses both world-space endpoints of the interval along the fixed main.

The historical stage name `bundled-tier1-coarse` includes these refinements per vanity position.

| Cell | WC station interval | Washer station interval | Refined points |
| --- | --- | --- | ---: |
| Best coarse cell | 6.62356–18.62356 | 13.24713–25.24713 | 50 × 50 = 2,500 |
| Nearest surviving cell changing both intervals | 18.62356–30.62356 | 25.24713–37.24713 | 48 × 48 = 2,304 |
| Other sampled cells | 17 cells | Up to three values per station | 17 × 9 = 153 |

The first two cells include every assigned ¼″ point and applicable off-grid hints or endpoints. Shared boundaries belong to the cell on their right. Each remaining sample takes a point from each third of the station list ordered by distance from the fitting hint, then checks the pairs. A coupled point changes both stations relative to the first point visited in that cell. Point counts include pruned assignments. An assignment can produce zero or multiple networks. Outside the initial winning cells, refinement sent 7,362 networks to the checker.

The default reports `stationSweepScope: local`, `stationSweepStatus: unresolved` and `optimizationComplete: false`. The 388,575,546 pending boxes count unopened cells and unvisited points in opened cells across outlet variants. This is a work count. It gives no bound on the number of legal routes. Use `optimizeMainStations: true` for a broader sweep up to the configured budget. A cutoff retains any feasible incumbent.

A regression in `tests/lane3-main-stations.test.ts` compares local and extended sweeps on a 13 × 13 grid. The local pass improves on the first cell, visits 95 distinct points and leaves 74 pending. The extended pass visits all 169 and finds a still cheaper pair outside the local samples. The measured search makes no global optimality claim.

Run the following with unused output paths. The first command reports the selected option, its near-contact neighbor and the roomiest observed option. The second checks the saved selection independently.

```sh
npx vite-node scripts/probe-lane3-branches.mts --default --save-route=/tmp/collector-ranges.json
npx vite-node scripts/check-lane3-network.mts /tmp/collector-ranges.json /tmp/collector-ranges-check
```

The measured acceptance test still fails at the directly mated terminal at z = 216. Only the last main pipe endpoint and the terminal port exceed z = 144. The independent checker and acceptance file are unchanged.
