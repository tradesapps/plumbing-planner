# Bathroom collector with catalog fitting allowances

**Tier 1, yellow, needs review. Hold merge.** The default measured four-fixture search chose a shared wet vent. The unchanged independent checker reports 0 violations, 0 unsupported rules, 11 wet-vent eligibility findings, 0 wet-vent air-path findings and 13 physical-modification warnings. The separate fitting audit found no negative hub gaps or unmatched bend angles in this layout. It does not certify construction.

![Plan showing the four junctions and revised shower crossings](bathroom-collector.svg)

## Why the route changed

At [the earlier checkpoint](shared-crossing.md), the 2-inch shower/lavatory branch tried to return directly into the main from the joist 4 side. The required 6.156 inches of centerline would put the return into joist 4. The new search order instead joins the shared branch to a 3-inch WC drain on the other side of the bay. It runs at x = 49 and returns to the existing main from that side. All four wyes receive a 45° approach in plan. Every nonvertical drain falls ¼ inch per foot. The existing main stays from (54, −6, 72) to (54, −9, 216).

- **Shower and lavatory.** The shower has only 4.25 inches from its outlet axis to the near joist face. The trap needs 6.594 inches to its outlet face alone. It points along the bay first, followed by two 45° bends and a transverse run at z = 40.75. The lavatory joins at x = 68.8125, before hole-4. The shared pipe joins the WC at (49, −5.400, 45.25).
- **WC and washer.** The WC turns 22.5° onto the collector at z = 28.0711. It returns through a 45° elbow to a 3×3 wye at z = 78.875. The washer drops at x = 45.75 after crossing joist 3 in the wall and joins separately at z = 90.875, downstream of the wet section.
- **Vents.** The previous WC and shower dry rises extended 17.54 and 25.00 inches beyond the wall, with noncatalog turns of 65.7°/69.3° and 13.8°/58.8°. This alternative eliminates both rises. The two 1½-inch dry vents rise vertically at (x, z) = (66.1875, 1.75) and (24, 1.75), inside the wall from z = 0 to 3.5. Both end in 90° vent ells at y = 42.25. A 3.094-inch lead and a 2.475-inch offset between two 45° fittings reach the stack at (52, 47.09375, 0).
- **Review needed.** This proposes a 2-inch wet path through the lavatory drain instead of a separate 2-inch WC dry branch. Verify WC vent sizing, wet-vent eligibility, trap-arm limits and the 1½-inch common dry header and stack before relying on it. If the WC requires a dedicated 2-inch rise, this option does not supply it. The washer has its own dry vent.

## Fitting comparison in inches

| Piece | Earlier available / required | Revised available / required | Revised gap |
| --- | ---: | ---: | ---: |
| Main lead | 1.438 / 5.000 | 6.876 / 6.625 | 0.251 |
| Shared 2-inch return | 3.978 / 6.156 | 6.365 / 6.156 | 0.209 |
| WC return | 6.365 / 6.750 | 7.073 / 6.750 | 0.323 |
| Lavatory return | 5.039 / 5.125 | 5.304 / 5.125 | 0.179 |

The search reserves the upstream run leg and any preceding downstream leg before choosing a main station. It derives lateral offsets from the 45° elbow and wye branch faces. The audit checks the straight pieces against Charlotte ABS dimensions, separately from the graph checker. Drain turns use nominal plan angles or a vertical transition with grade. Air elbows use the full 3D angle. The 16 nominal elbows are 22.5°, 45° or 90°.

These are **model estimates**. The takeoffs use reducing-tee envelopes pending actual part selection. Fixture and terminal connections have no modeled allowance. The WC uses a 3-inch long sweep, with only 0.019 inch between its inlet face and the modeled subfloor underside. Verify flange, actual hub diameters, fitting orientation, body and installation clearance, and manufacturing tolerances. The catalog lists minimum hub dimensions. Positive gaps alone do not establish fit in the field.

## Search and modification costs

The search examined 21 coarse boxes across three outlet positions, pruned 0, refined 0 and built 48 networks. The checker rejected 45 and marked 3 for review. The fixed vanity lies in stud 5. At −2.1875 inches the estimated takeoff hub extends into the stud bore. At +2.1875 inches neither occurs. The selected cost is **3,141.97** in model units. Optimization is incomplete. There is no minimum-cost claim.

| Adjustment | Original (x, y, z) | Revised (x, y, z) | Cost |
| --- | --- | --- | ---: |
| Vanity | (64, 24, 1.75) | (66.1875, 24, 1.75) | 450.00 |
| Hole-2, joist 6 | (91, −5.25, 30) | (91, −4.4857, 40.75) | 775.95 |
| Hole-3, joist 5 | (75, −5.25, 30) | (75, −4.8191, 40.75) | 774.62 |
| Hole-4, joist 4 | (59, −5.25, 30) | (59, −5.1524, 40.75) | 774.03 |

The three 2½-inch hole moves are corrections to simplified inputs. They would require separate structural review if the original holes exist. Hole-1 stays unused. The route proposes no new joist bores. Other changes are two subfloor bores and two bottom-plate bores at 16 each, two stud bores on studs 4 and 5 at 16 each, and one positive-side sister on stud 3 at 32.

## Straight pieces

All coordinates are world inches. Gap equals 3D centerline length less the two fitting face allowances. Estimated pipe cut adds socket depths inferred from the coupling at fitting ends only. These figures omit unmodeled fixture parts and should not be used as a fabrication list.

| Pipe | Size | From (x, y, z) | To (x, y, z) | Length | Face A | Face B | Gap | Est. cut |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `wall-run.fixture-1` | 2 | (66.1875, 24, 1.75) | (72.5625, 23.8672, 1.75) | 6.376 | 1.938 | 2.250 | 2.189 | 3.876 |
| `drop.fixture-1` | 2 | (72.5625, 23.8672, 1.75) | (72.5625, -4.1031, 1.75) | 27.970 | 2.250 | 3.250 | 22.470 | 24.158 |
| `arm.fixture-1.downstream.1` | 2 | (72.5625, -4.1031, 1.75) | (72.5625, -4.8375, 37) | 35.258 | 3.250 | 1.500 | 30.508 | 32.195 |
| `arm.fixture-1.downstream.2` | 2 | (72.5625, -4.8375, 37) | (68.8125, -4.948, 40.75) | 5.304 | 1.500 | 3.625 | 0.179 | 1.867 |
| `drop.fixture-4` | 2 | (96, 0, 30) | (96, -4.1851, 30) | 4.185 | 0.000 | 2.500 | 1.685 | 2.529 |
| `arm.fixture-4.1` | 2 | (96, -4.1851, 30) | (96, -4.3621, 38.5) | 8.502 | 6.594 | 1.500 | 0.408 | 2.096 |
| `arm.fixture-4.2` | 2 | (96, -4.3621, 38.5) | (93.75, -4.4284, 40.75) | 3.183 | 1.500 | 1.500 | 0.183 | 1.870 |
| `arm.fixture-4.3` | 2 | (93.75, -4.4284, 40.75) | (68.8125, -4.948, 40.75) | 24.943 | 1.500 | 5.000 | 18.443 | 20.130 |
| `shared.fixture-4.1` | 2 | (68.8125, -4.948, 40.75) | (53.5, -5.267, 40.75) | 15.316 | 1.375 | 1.500 | 12.441 | 14.128 |
| `shared.fixture-4.2` | 2 | (53.5, -5.267, 40.75) | (49, -5.3996, 45.25) | 6.365 | 1.500 | 4.656 | 0.209 | 1.897 |
| `drop.fixture-2` | 3 | (54, 0, 16) | (54, -4.7695, 16) | 4.769 | 0.000 | 4.000 | 0.769 | 2.269 |
| `arm.fixture-2.1` | 3 | (54, -4.7695, 16) | (49, -5.0417, 28.0711) | 13.068 | 4.000 | 0.812 | 8.256 | 11.256 |
| `arm.fixture-2.2` | 3 | (49, -5.0417, 28.0711) | (49, -5.3996, 45.25) | 17.183 | 0.812 | 5.000 | 11.370 | 14.370 |
| `shared.fixture-2.1` | 3 | (49, -5.3996, 45.25) | (49, -5.9959, 73.875) | 28.631 | 0.812 | 1.750 | 26.069 | 29.069 |
| `shared.fixture-2.2` | 3 | (49, -5.9959, 73.875) | (54, -6.1432, 78.875) | 7.073 | 1.750 | 5.000 | 0.323 | 3.323 |
| `wall-run.fixture-3` | 2 | (24, 24, 1.75) | (45.75, 23.5469, 1.75) | 21.755 | 1.938 | 2.250 | 17.567 | 19.255 |
| `drop.fixture-3` | 2 | (45.75, 23.5469, 1.75) | (45.75, -4.4653, 1.75) | 28.012 | 2.250 | 3.250 | 22.512 | 24.200 |
| `arm.fixture-3.downstream.1` | 2 | (45.75, -4.4653, 1.75) | (45.75, -6.1502, 82.625) | 80.893 | 3.250 | 1.500 | 76.143 | 77.830 |
| `arm.fixture-3.downstream.2` | 2 | (45.75, -6.1502, 82.625) | (54, -6.3932, 90.875) | 11.670 | 1.500 | 4.656 | 5.514 | 7.201 |
| `main.upstream` | 3 | (54, -6, 72) | (54, -6.1432, 78.875) | 6.876 | 0.000 | 6.625 | 0.251 | 1.751 |
| `main.fixture-2.downstream` | 3 | (54, -6.1432, 78.875) | (54, -6.3932, 90.875) | 12.003 | 1.625 | 5.000 | 5.378 | 8.378 |
| `main.fixture-3.downstream` | 3 | (54, -6.3932, 90.875) | (54, -9, 216) | 125.152 | 0.812 | 0.000 | 124.340 | 125.840 |
| `dry-rise.fixture-1` | 1.5 | (66.1875, 24.125, 1.75) | (66.1875, 42.25, 1.75) | 18.125 | 3.000 | 1.188 | 13.938 | 15.438 |
| `dry-rise.fixture-3` | 1.5 | (24, 24.125, 1.75) | (24, 42.25, 1.75) | 18.125 | 3.000 | 1.188 | 13.938 | 15.438 |
| `air-header.1` | 1.5 | (24, 42.25, 1.75) | (52, 42.25, 1.75) | 28.000 | 1.188 | 2.656 | 24.156 | 25.656 |
| `air-header.2` | 1.5 | (52, 42.25, 1.75) | (66.1875, 42.25, 1.75) | 14.188 | 2.656 | 1.188 | 10.344 | 11.844 |
| `air-stack-lead` | 1.5 | (52, 42.25, 1.75) | (52, 45.3438, 1.75) | 3.094 | 1.719 | 1.125 | 0.250 | 1.750 |
| `air-stack-jog` | 1.5 | (52, 45.3438, 1.75) | (52, 47.0938, 0) | 2.475 | 1.125 | 1.125 | 0.225 | 1.725 |
| `air-stack-rise` | 1.5 | (52, 47.0938, 0) | (52, 96.05, 0) | 48.956 | 1.125 | 0.000 | 47.831 | 48.581 |

## Reproduce

The first command exports a new network and prints the audit under `selected.construction`. The second independently rechecks the export against the baseline site. The acceptance test still applies the z = 144 floor boundary to the declared terminal at z = 216. The exit-pair decision remains with Thomas.

```sh
out=$(mktemp -d)
npx vite-node scripts/probe-lane3-branches.mts --default --save-route="$out/route.json"
npx vite-node scripts/check-lane3-network.mts "$out/route.json" "$out/check"
npx vitest run tests/lane3-fitting-space.test.ts tests/lane3-shared-crossing.test.ts
```
