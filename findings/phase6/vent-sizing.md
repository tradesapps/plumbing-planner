# Measured vent comparison

**Yellow Tier 1 · local, unresolved · hold merge.** Both four-fixture examples require wet-vent review. Neither authorizes field work. The main stays at (54, −6, 72) through (54, −9, 216). The WC and washer wyes are at z = 78.875 and 85.75. No new joist bores.

## Reading the saved route

The [default four-fixture route](shared-drain-route.json) records its yellow Tier 1 selection and the unresolved local search in `selection`. The six 2 in pipes in the table carry wastewater and also provide a wet-vent path. Each has `service: "drain"`, its original directed `drainFlow` and `supplementalVent: true`.

| Physical drain | Saved pipe IDs |
| --- | --- |
| Lavatory wall run and drop | `wall-run.fixture-1`, `drop.fixture-1` |
| Lavatory approach to the shower junction | `arm.fixture-1.downstream.1`, `arm.fixture-1.downstream.2` |
| Combined drain to the WC junction | `shared.fixture-4.1`, `shared.fixture-4.2` |

Run `npx vite-node scripts/check-lane3-network.mts findings/phase6/shared-drain-route.json /tmp/shared-drain-check` to recheck the file. In code, call `toCheckerNetwork(saved)` before `checkPortNetwork`. It restores the checker's internal `wet-vent` tag on explicitly marked drains. Older files already have that tag. The separate `supplementalVentPipeIds` list applies only to direct dry takeoff connections. The downstream washer discharge stays separate.

The 11 wet-vent review findings include these six shared drains, three downstream reachability findings and two fixture summaries. Only the six identified drains receive the marker. The 1½ in lavatory dry leg remains provisional pending confirmation under the Washington-adopted UPC.

## What was compared

The bounded checks in `tests/lane3-fitting-space.test.ts` use eight boxes per outlet variant. The first reselects the outlet within the measured vanity flex. The second holds the previous +2.1875 in position and requests a 2 in lavatory dry leg. They are two geometric witnesses with different framing changes. Their prices are not a diameter-only cost comparison.

| Measurement | 1½ in bathroom dry leg | 2 in bathroom dry leg |
| --- | --- | --- |
| Lavatory outlet x and shift | 61.0625 (−2.9375) | 66.1875 (+2.1875) |
| Lavatory dry rise | 18.125 vertical | 7.66678 vertical, 3.02143 diagonal, 7.66678 vertical |
| Upper elbow x | 61.0625 | 67.34375 |
| Header 2 length / exposed gap | 8.84375 / 3.6875 | 15.125 / 9.625 |
| Stud 5 | Drain crosses a positive-side sister | Header crosses a negative-side sister |
| Washer rise / header 1 | 1½ in / 1½ in | 1½ in / 1½ in |
| Common lead, jog and rise | 2 in | 2 in |
| Checker | needs_review | needs_review |
| Violations / unsupported / eligibility reviews | 0 / 0 / 11 | 0 / 0 / 11 |
| Modification warnings / fitting-space blockers | 14 / 0 | 14 / 0 |
| Bounded score | 3141.80500 | 3153.84976 |

The 1½ in lavatory dry rise and header total 26.96875 in. The modeled path including the common stack to the specified terminal is about 81.12 in, within the project's 60 ft limit for 1½ in. Verify any unmodeled run to the outdoor termination.

The 2 in option uses two 22½° bends to keep the header elbow out of stud 5. Its diagonal has 0.33393 in between hub faces. The header passes through paired 2.5 in openings at x = 62.5 and 64, y = 42.25, z = 1.75. The 1½ in option puts that header entirely on the stack side of stud 5. Both preserve the washer's separate dry vent and its downstream drain junction.

The default sweep at `d152a2c` reproduced the first bounded network. It checked 15,372 candidates, with 7,740 rejected and 7,632 needing review. Six cells were fully refined and 51 sampled. That run left 388,575,546 work units pending. The interval pass at `925e65e` left 373,414,797 units pending. The [framed-floor and branch reach pass](main-station-ranges.md) reproduced the same network and left 27,367,095 pending.

## Common stack geometry

With the tee at the original x = 52, the stud 4 face at x = 48.75 leaves 3.25 in. The modeled tee with a smaller inlet reserves 3.21875 in including the bushing. [Charlotte DC-DWV, April 7, 2026, page 18](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=18) gives C = 5/32 in for part 107, 2 × 1½ in ABS, image 1. Only 0.03125 in would remain against a requested 0.25 in. Moving the tee to x = 52.21875 gives the full 0.25 in gap. Both headers meet at y = 42.25, z = 1.75. The two 22½° bends below are in the vent only.

| Common section | From (x, y, z) | To (x, y, z) | Length | Exposed gap |
| --- | --- | --- | ---: | ---: |
| Lead | (52.21875, 42.25, 1.75) | (52.21875, 47, 1.75) | 4.75000 | 0.25000 |
| Jog | (52.21875, 47, 1.75) | (52, 51.25775, 0) | 4.60856 | 1.92106 |
| Rise | (52, 51.25775, 0) | (52, 96.05, 0) | 44.79225 | 43.44850 |

The modeled stack goes through both existing top plates at x = 52, z = 0. The adapter infers 2.375 in openings from the existing 2 in stack OD. There is **zero spare diameter**. Its centerline is on the wall face, so the pipe projects 1.1875 in beyond that face. Confirm the actual enclosure, plate edges, reinforcement and fit before relying on that assumption. No new plate cut is inferred for the stack.

The [sizing notes and sources](../../docs/MAIN_FIRST_SEARCH_EXPERIMENT.md#common-vent-sizing-and-the-bathroom-dry-leg) explain the 6 DFU and 9 DFU checks and the scope of the vent fitting corrections. The reported gaps use estimated socket depths. Drain fitting dimensions, including the earlier 0.17945 in lavatory return margin, still use the previous convention and require separate verification.

## Reproduction

Run `npx vitest run tests/lane3-vent-sizing.test.ts tests/lane3-fitting-space.test.ts` for the table checks and both bounded routes. Run `npx vite-node scripts/probe-lane3-branches.mts --default --save-route=/tmp/vent-route.json` with an unused output name for the broader local sweep, then `npx vite-node scripts/check-lane3-network.mts /tmp/vent-route.json /tmp/vent-recheck` for a separate graph and framing check.
