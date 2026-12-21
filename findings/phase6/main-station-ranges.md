# Main wye ranges and fit review

**Hold merge. Both options are yellow and need review.** For review I would use the washer wye at z = 85.75. Moving it ¼ inch downstream from the lowest-cost sample gives the two wye hubs 0.25149 inches of separation instead of 0.00144. The cost score increases by 0.00750. Neither option establishes field fit or wet-vent eligibility.

## Measured four-fixture search

The fixed main runs from (54, −6, 72) to (54, −9, 216). Stations below are horizontal inches from the start, so world z = 72 + station and world y = −6 − station / 48. All centers and gaps are in inches.

| Option | WC station | Washer station | Washer world y / z | Gap between wye hubs | Minimum known gap across pipes | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Selected by cost | 6.875 | 13.50 | −6.28125 / 85.50 | 0.00144 | 0.00144 | 3141.81189 |
| Largest minimum gap observed without audit blockers, cheapest tie | 6.875 | 13.75 | −6.28646 / 85.75 | 0.25149 | 0.17945 | 3141.81939 |

The selected center-to-center span is 6.62644 along the grade. Subtracting the WC wye downstream leg (1.625) and the washer wye upstream leg (5) leaves practically no working space. Socket insertion brings the cut length to 3.00144 but does not increase the gap. The limiting piece in the roomier layout is the lavatory return.

| Main wye | Ordered main range | Range with other selected wye fixed | Selected world point |
| --- | --- | --- | --- |
| WC | 6.62356–136.56411 | 6.62356–6.87644 | (54, −6.14323, 78.875) |
| Washer | 13.24713–143.18768 | 13.49856–143.18768 | (54, −6.28125, 85.5) |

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

The default search evaluated 81 coarse and 297 refined boxes over three outlet positions. It checked 510 networks, rejected 276 and returned 234 yellow checker outcomes. None screened unconditionally. Rechecking the saved selection produced 0 violations, 0 unsupported rules, 11 wet-vent eligibility advisories and 13 physical-modification warnings.

The stage name `bundled-tier1-coarse` is retained for existing diagnostics. It now includes refinement. The default search compares initial seeds, sweeps each station across coarse cells of the selected topology, then varies each station on the quarter-inch grid in the best cell. It keeps exact fitting endpoints and off-grid hints. The remaining coupled search is **unresolved**. The reported 388,606,464 pending boxes count unopened cells and unswept lattice points in opened cells across outlet variants. This is a work count, not a count of legal routes. Set `optimizeMainStations: true` to continue the coupled search up to the configured budget instead of stopping after the local comparison. A cutoff preserves a witness if present and reports incomplete optimization.

Run the following with unused output paths. The first command reports the selected and roomiest observed options. The second checks the saved cost winner independently.

```sh
npx vite-node scripts/probe-lane3-branches.mts --default --save-route=/tmp/collector-ranges.json
npx vite-node scripts/check-lane3-network.mts /tmp/collector-ranges.json /tmp/collector-ranges-check
```

The measured acceptance test still fails at the directly mated terminal at z = 216. Only the last main pipe endpoint and the terminal port exceed z = 144. The independent checker and acceptance file are unchanged.
