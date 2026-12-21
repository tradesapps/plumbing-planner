# Shared joist crossing on the measured bathroom

> Historical result at `e69f6f9`. The [revised collector](bathroom-collector.md) replaces this layout after fitting and vent checks found conflicts.

The default Lane 3 search found a **Tier 1** route for all four fixtures in `tests/fixtures/thomas-bathroom-2026-12-08.json`. The independent checker returned `screened` with 0 violations, 0 review findings, 0 unsupported rules and 19 warnings for physical modifications. The fixed vanity won at 700.70 cost units. The coarse search stopped with an incumbent and `optimizationComplete: false`. Lower-cost routes may exist.

![Drain plan with the common hole and three height adjustments](shared-crossing.svg)

## How the search routed it

The wall outlet in the intermediate joist bay can enter a floor branch before it reaches the main. The builder tries this connection on enumerated all-dry orders, places the return upstream of the start of the existing main, and derives the elevations backwards from the fixed wye. The ordinary independent drops remain in the search. Each full candidate goes through the same checker.

- The lavatory drops at x = 69.5 and joins the shower at (65.9375, −4.911, 30). Only the combined 2-inch drain passes through hole-4. The centerline turns at x = 56.8125, leaving 0.25 inches between the pipe surface and joist 4. Its 45° return begins at z = 70.625, before the fixed main starts.
- The washer runs through the wall and drops at x = 45.75, on the main side of joist 3. It runs parallel to the main until its 45° return. The WC offsets to x = 49.5. Both clear each other and the fixed main.
- The existing 3-inch main stays on (54, −6, 72) to (54, −9, 216). Its three incoming branches join at z = 73.4375, 85.4375 and 97.4375. All four wyes are 45° in plan. Horizontal drains fall ¼ inch per foot. All four vents are dry. Only the WC air branch is 2 inches.
- The route uses neither a new joist bore nor a yellow allowance. The three hole moves adjust Thomas's simplified input. They do not authorize drilling or relocating an installed opening. The checker does not establish a usable enclosure for the WC and shower rises through the floor away from the wall. Check those locations, fitting take-up, short straight lengths, framing and combined branch capacity before considering construction.

## Remaining acceptance failure

The unchanged measured test checks the terminal at z = 216, then applies the floor boundary at z = 144 to every port except actual main pipe endpoints. The two ports beyond the floor are `main.fixture-3.downstream.to` and its single, coincident mate `main.terminal`. The test exempts only the former. Removing the mate fails the checker's one-connection-per-port rule. No other port is outside the floor. A narrow potential correction is to require the declared terminal to be directly connected to the final main pipe endpoint, check both at the fixed end point with opposing axes, and allow only that exit pair beyond the floor. The acceptance file and checker remain unchanged.

## Reproduction

Use a fresh directory for each run. The export refuses to overwrite an existing file.

```sh
out=$(mktemp -d)
npx vite-node scripts/probe-lane3-branches.mts --default --save-route="$out/route.json"
npx vite-node scripts/check-lane3-network.mts "$out/route.json" "$out/check"
npm test -- tests/lane3-phase4-measured.test.ts
```

The 192 fixed-station cases in the probe's no-argument mode each put every wye on the main. That diagnostic still rejects all 192 and does not exercise the new upstream join.

## Five cost comparisons

Each run used all three outlet positions and examined 15 coarse boxes, pruned 0 and refined 0. The checker screened 3 of 42 candidates and rejected 39. The selected geometry was the same for every weight set. Wall times are from a shared CPU during testing.

| Weights | Selected cost | Seconds |
| --- | ---: | ---: |
| base | 700.70 | 18.88 |
| w1 ±30% | 775.71 | 12.39 |
| w2 ±30% | 674.68 | 12.19 |
| w3 ±50% | 778.09 | 12.61 |
| w4 ±50% | 630.20 | 14.37 |

## Priced modifications

The three 2.5-inch holes stay at z = 30. Hole-1 is unused. One modification can cover multiple paired openings, so the 13 cost entries account for 19 checker warnings.

| Member | Change | Cost |
| --- | --- | ---: |
| subfloor | subfloor-bore · drop.fixture-1 (2.5 in) | 16.00 |
| plate-bottom | plate-bore · drop.fixture-1 (2.5 in) | 16.00 |
| joist-6 | move-hole · hole-2 (91, -5.25, 30) → (91, -4.38849, 30) | 62.03 |
| joist-5 | move-hole · hole-3 (75, -5.25, 30) → (75, -4.72182, 30) | 38.03 |
| joist-4 | move-hole · hole-4 (59, -5.25, 30) → (59, -5.05516, 30) | 18.00 |
| subfloor | subfloor-bore · drop.fixture-3 (2.5 in) | 16.00 |
| plate-bottom | plate-bore · drop.fixture-3 (2.5 in) | 16.00 |
| stud-4 | stud-bore · air-header.1 (2 in) | 16.00 |
| stud-6 | stud-bore · air-header.4 (2 in) | 16.00 |
| subfloor | subfloor-bore · dry-rise.fixture-2 (2.5 in) | 16.00 |
| subfloor | subfloor-bore · dry-rise.fixture-4 (2.25 in) | 16.00 |
| stud-5 | stud-sister · 1.5 in on +x, paired drain and header bores | 32.00 |
| stud-3 | stud-sister · 1.5 in on +x, paired drain and header bores | 32.00 |

## Selected pipe table

World coordinates are (x, y, z) in inches, rounded to five decimals. The exported network retains full precision.

| Pipe | Nominal in | From | To |
| --- | ---: | --- | --- |
| `wall-run.fixture-1` | 2 | (64, 24, 1.75) | (67.75, 23.92188, 1.75) |
| `wall-run.fixture-1.bay` | 2 | (67.75, 23.92188, 1.75) | (69.5, 23.88542, 1.75) |
| `drop.fixture-1` | 2 | (69.5, 23.88542, 1.75) | (69.5, -4.29134, 1.75) |
| `arm.fixture-1.downstream.1` | 2 | (69.5, -4.29134, 1.75) | (69.5, -4.80566, 26.4375) |
| `arm.fixture-1.downstream.2` | 2 | (69.5, -4.80566, 26.4375) | (65.9375, -4.91063, 30) |
| `drop.fixture-4` | 2 | (96, 0, 30) | (96, -4.28432, 30) |
| `arm.fixture-4.upstream` | 2 | (96, -4.28432, 30) | (82.21875, -4.57143, 30) |
| `arm.fixture-4.downstream` | 2 | (82.21875, -4.57143, 30) | (65.9375, -4.91063, 30) |
| `shared.fixture-4.1` | 2 | (65.9375, -4.91063, 30) | (56.8125, -5.10073, 30) |
| `shared.fixture-4.2` | 2 | (56.8125, -5.10073, 30) | (56.8125, -5.94708, 70.625) |
| `shared.fixture-4.3` | 2 | (56.8125, -5.94708, 70.625) | (54, -6.02995, 73.4375) |
| `drop.fixture-2` | 3 | (54, 0, 16) | (54, -4.75567, 16) |
| `arm.fixture-2.upstream` | 3 | (54, -4.75567, 16) | (50.50866, -4.85853, 19.49134) |
| `arm.fixture-2.downstream.1` | 3 | (50.50866, -4.85853, 19.49134) | (49.5, -4.88825, 20.5) |
| `arm.fixture-2.downstream.2` | 3 | (49.5, -4.88825, 20.5) | (49.5, -6.14737, 80.9375) |
| `arm.fixture-2.downstream.3` | 3 | (49.5, -6.14737, 80.9375) | (54, -6.27995, 85.4375) |
| `wall-run.fixture-3` | 2 | (24, 24, 1.75) | (45.75, 23.54688, 1.75) |
| `drop.fixture-3` | 2 | (45.75, 23.54688, 1.75) | (45.75, -4.46527, 1.75) |
| `arm.fixture-3.downstream.1` | 2 | (45.75, -4.46527, 1.75) | (45.75, -6.28688, 89.1875) |
| `arm.fixture-3.downstream.2` | 2 | (45.75, -6.28688, 89.1875) | (54, -6.52995, 97.4375) |
| `main.upstream` | 3 | (54, -6, 72) | (54, -6.02995, 73.4375) |
| `main.fixture-4.downstream` | 3 | (54, -6.02995, 73.4375) | (54, -6.27995, 85.4375) |
| `main.fixture-2.downstream` | 3 | (54, -6.27995, 85.4375) | (54, -6.52995, 97.4375) |
| `main.fixture-3.downstream` | 3 | (54, -6.52995, 97.4375) | (54, -9, 216) |
| `dry-rise.fixture-1` | 1.5 | (67.75, 24.04688, 1.75) | (67.75, 42.25, 1.75) |
| `dry-rise.fixture-3` | 1.5 | (24, 24.125, 1.75) | (24, 42.25, 1.75) |
| `air-header.1` | 1.5 | (24, 42.25, 1.75) | (50.50866, 42.25, 1.75) |
| `air-header.2` | 1.5 | (50.50866, 42.25, 1.75) | (52, 42.25, 1.75) |
| `air-header.3` | 1.5 | (52, 42.25, 1.75) | (67.75, 42.25, 1.75) |
| `air-header.4` | 1.5 | (67.75, 42.25, 1.75) | (82.21875, 42.25, 1.75) |
| `air-stack-jog` | 1.5 | (52, 42.25, 1.75) | (52, 42.25, 0) |
| `air-stack-rise` | 1.5 | (52, 42.25, 0) | (52, 96.05, 0) |
| `joist-space-vent.fixture-2` | 2 | (50.50866, -4.73353, 19.49134) | (50.50866, -3.1875, 21.03737) |
| `dry-rise.fixture-2` | 2 | (50.50866, -3.1875, 21.03737) | (50.50866, 42.25, 21.03737) |
| `joist-space-header.fixture-2` | 2 | (50.50866, 42.25, 21.03737) | (50.50866, 42.25, 1.75) |
| `joist-space-vent.fixture-4` | 1.5 | (82.21875, -4.44643, 30) | (82.21875, -2.95, 28.50357) |
| `dry-rise.fixture-4` | 1.5 | (82.21875, -2.95, 28.50357) | (82.21875, 42.25, 28.50357) |
| `joist-space-header.fixture-4` | 1.5 | (82.21875, 42.25, 28.50357) | (82.21875, 42.25, 1.75) |
