# Main wye ranges and fit review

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

## Coverage and reproduction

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
