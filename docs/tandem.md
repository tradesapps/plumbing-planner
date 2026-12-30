# Two branches on a shared 3″ main

Try `/tandem.html`. Both initial branches reach the main in isolation. **Detail** shows a real intersection of the two straight pipe axes. **Pin A** fixes both ends of the shower diagonal. Choose **Solve remainder** to move B upstream. The blue vent riser, lower shower, upper stud holes and B inlet stay fixed. The single main now has three cuts. Saving is enabled for a joint witness only.

**Pin B** applies to the starting layout, just like the two station sliders. At 134″, the best remaining downstream space is 0.37783″ short for this arrangement. Try the close spacing preset with B pinned to see an unresolved case. At the tight preset, either branch can move to make room. The sliders set starting stations. The solver uses continuous positions within the stated limits.

## What this proves

The [inclined shower](section.md) feeds the left bay. B begins at a planted 2″ pipe end (24, −4.629156996358521, 48) with the same ¼″/ft heading as the 3″ main. No upstream B trap or vent is claimed. Both use a 321 bend, diagonal and [601 reducing wye](stack.md) downstream of the framing. No competing branches or headers. Assume the displayed joist openings remain unused, room beyond both ends, nominal shoulders, unverified profiles and open installation access. No permission or code conclusion.

Plan stations a and b start at the upstream main end. Let c = cos(atan(1/48)). The distance between junctions along the main is Δ = (a−b)/c. Both diagonal headings are identical and make exactly 45° with the main. Fixed grade makes the parallel feed lines independent of the station. The considered station limits are [110.36746, 141.62052] and [89.99497, 141.62052] approximately. These come from `farTurn`, including the conservative end screens and a free 1½″ socket allowance at the downstream end.

- The main stop spacing of each wye is 5″. The intervening pipe needs two 1½″ seated ends. Less than 8″ between junctions cannot work here.
- If A enters first with at least 8″ spacing, its diagonal hits B’s feed on the centerline. At B's X coordinate the point on A’s diagonal is B's turn plus Δ times the feed direction. The transverse distance from A's turn to this point is over 20″ and from there to the main is 14″. The point is beyond both diagonal hubs. It lies at least 8″ back from B's turn and well downstream of the fixed B inlet. This is a physical collision throughout the reversed order in these limits.
- With B first, compare the bay separation, Δ−5.62 and (Δ−2.38)/√2 to 4.75″. These are respectively the lateral gap between the parallel feeds, a lower bound along the main from B's branch to A’s upstream lip, and a perpendicular bound from A's diagonal to B’s feed and downstream lip. The distance target reserves two provisional 2¼″ envelopes and ¼″ extra. The two coaxial barrels use their actual stop and lip lengths. This sufficient screen accepts Δ ≥ 10.37″. The interval from 8″ to 10.37″ stays undecided by this screen. Only the specified fitting order, roll, pins, stations, grade and diameter are covered.

Use the upper bound on A minus the lower bound on B with held values substituted to check ordered spacing. A positive result rebuilds both branches, compares both endpoints of any pinned diagonal and computes the three consecutive main pieces. The nominal solution uses 0.01″ extra separation where available. This is a reproducible witness, with no claim of optimality.

## Checks

```sh
node_modules/.bin/vite-node scripts/tandem.ts | python3 -B scripts/tandem_check.py
python3 -B scripts/tandem_check.py reach-shared-main.json
python3 -B scripts/tandem_viewer_check.py http://localhost:3000/tandem.html
```

The checker walks the three main pieces, reconstructs the turns from the stops, verifies both directions and pins, and independently reconnects the shower and wall. A grid of 84 starting pairs with four pin policies gave 242 joint witnesses, 67 scoped exclusions and 27 unresolved. These synthetic variations are not a recovery rate on field bathrooms.
