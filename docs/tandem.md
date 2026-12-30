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

## A third fitting arrangement

Try `/tandem.html?pin=b`. The separate 3″ ties run out of space with B held at 134″. Choose **Try a 600 wye**. The pipe axes that collided now have an intentional 45° junction. The 2″ feed into B's turn must be cut into two. Pin that feed too, or hold A's diagonal, to rule out this change. `/tandem.html?pin=b&join=600` opens the comparison directly.

The [600 reference](stack.md) gives 5″ total barrel, 1.38″ downstream, 3.63″ side and ¾″ insertion. At A=120 and B=134, the crossing at Z = 178.00503″ is the new junction. The shower diagonal is 23.69249″ instead of 42.49222″. The 11.12304″ link to B's elbow has 9.62304″ exposed. The former wye on A never appears in the combined cut list. B’s held diagonal, its 601, the vent riser and the main ends remain in place. This is a conditional alternative. A shared 2″ section changes capacity, vent and access questions. No fixtures or discharge loads have been assigned to B.

Keep A’s elbow placement window from the separate trial. Moving its virtual station slides the elbow and the intersection the same amount in plan. The virtual station is just a coordinate. The physical link length is (b−a)/c minus the 1.38″ stop and 1.5″ elbow setback. Require two ¾″ sockets. Take the original elbow if possible, otherwise the middle of the permitted interval. The result must also clear the framing end screen. No attempt to move an already held diagonal.

```sh
node_modules/.bin/vite-node scripts/combine.ts | python3 -B scripts/combine_check.py
python3 -B scripts/combine_check.py reach-shared-main.json
```

The independent reconstruction walks the actual main and the feed from B’s upstream end, then reconstructs A backwards through the new wye. It extends the diagonal mathematically to use the separate shower checker. This extension is absent from the physical cuts. Across the same 336 controls there were 126 combined witnesses, including 14 of 67 exclusions for separate wyes and 21 of 27 unresolved cases. A was held in 168 of the 336 trials. The remaining 42 lacked space in the specified elbow window. Cases reuse the same fixture geometry, so these counts measure a change of arrangement on the controls, not independent field performance.

## Does another bend help if B is glued?

Open `/tandem.html?pin=b&feed=held`. The panel asks a different question from the two-elbow comparison. Keep the continuous B route from its inlet through its 601 intact. Keep both main ends fixed. Start A at the far joist end, X ≈ 3.62018, depth ≈ 6.45325, Z = 144. Allow any continuous A path, with arbitrary turns and overshoot. Require these conditions throughout the trial.

- Both paths gain at least 1″ depth per 48″ of plan travel on every subpath, including through the nominal fitting centerlines. The paths can turn in plan. The through main has exactly that grade.
- B is a continuous graph in plan, moving forward in Z from (24, 48) to (38, 72 + b), with X between those values and strictly less than 38 until the junction. Demand at least 1″ between the two axes at a plan overlap. This deliberately permissive separation is an assumption about the model. A different centerline definition or clearance needs a new bound.
- A has to enter this main by a second 601. No tapping B, changing bodies, changing the receiving segment, alternate waste lines or pumped flow. The sockets require 8″ developed junction spacing. A downstream tie also needs 0.88″ to its outlet stop and 1½″ for the last seated end.

Take depth positive down. Write c = cos(atan(1/48)). A downstream tie needs 10.38″ on the main after B. At b = 134″ it is 0.37783″ short. For upstream ties, extend any earlier path along the main to the latest possible center, Z = 72 + b − 8c. This favors success and still stops before B.

Let H be the difference between the main and starting values of depth − Z/48, D the plan advance in Z to that latest point and X the transverse distance. The length available in plan is at most L = D + 48H. Shorter than the direct distance excludes by grade. Otherwise fold every reversal into positive Z travel. The triangle inequality gives total absolute travel in Z at most √(L² − X²). Any overshoot beyond either endpoint must therefore be at most

    (√(L² − X²) − D) / 2.

This permits reversing as often as desired. At the original setting even the most favorable overshoot is only 2.476″. Both ends of B remain out of reach. In plan A starts to the left of B and finishes to the right. By continuity it crosses B’s plan graph, even if A doubles back. Along either path depth − Z/48 cannot decrease. At equal Z the greatest possible difference in depth is at most the main offset minus the smaller starting offset. That is just 0.29676″ rounded up here. This excludes the crossing with 1″ separation. Together the two tests exclude a separate tie under these assumptions.

Raising the starting end ⅛″ allows 5.90236″ overshoot. The longitudinal budget alone would allow over 8″. Raising it ¼″ leaves the upstream case open by this test. The height control changes the calculation only. A field measurement or another inlet path would need a new layout.

Run `node_modules/.bin/vite-node scripts/barrier.ts | python3 -B scripts/barrier_check.py`. The checker reflects the target across a hypothetical extreme Z plane, bisects the furthest reachable plane at 48 decimal digits and compares the labels and bounds over 2,870 synthetic variations. The TypeScript calculation uses outward intervals around the supplied nominal data. No rounding of a displayed margin enters an exclusion. The nominal part centers, grade assumption through fittings, unknown construction and physical packing still limit transfer to real work.

## When a second reading is useful

In the intact-feed panel expand **Which reading matters?** Start with two independent ±¼″ plan readings from the upstream datum to B and to the end of the main. Their difference can be off by ½″. In the default 134″ trial that leaves 9½–10½″ of horizontal run. A direct ±¼″ measurement of the remaining length instead gives 9¾–10¼″. Even at best that is 0.12778″ short, rounded to five decimals, after converting to the slanted axis. A shift of the common origin cancels. These intervals do not cover unknown socket setbacks or slope.

For upstream crossings, the travel bound grows with starting height. It also grows with the latest upstream station when the path has enough length even in a straight line. In the overshoot formula the derivative with respect to D is (L/√(L²−X²)−1)/2 ≥ 0. Give A the highest permitted start and B the furthest station. The depth spread uses the smaller starting offset, so also favors passing. For the downstream test give each measurement its independent best value. A surviving bound can be inconclusive even if these readings cannot all occur together.

If the downstream main is solid and continuously occupied, the same obstacle graph extends past B along the 3″ axis to the measured end. The latest upstream tie stays strictly before B. Keep the same minimum separation against this longer path. Add only the shortest remaining run to the distance A must overshoot to escape. This resolves the +¼″ height example when the remaining run is measured directly. Uncheck the continuation to keep the original shorter barrier. The test makes no new hole or installation proposal.

`node_modules/.bin/vite-node scripts/barrier-survey.ts | python3 -B scripts/barrier_survey_check.py` checks 1,300 uncertainty boxes, including 299 closed ones. The separate reflection check examines 125 concrete combinations per box. Those samples challenge the interval result. The inequalities provide the continuous coverage.

## Start B at the wall

Open `/tandem.html?case=clean&pin=b&feed=held&drop=street`. Inspect **Wall drop**, then **Feed joint**. The blue piece is already cut and both ends are pinned. Only the drop close-up hides the foreground joist. The solver keeps both sides of the bay in every view. Compare these choices under **Where does B start?**

| Six elbows at the same wall and grade | First lip below deck | Least separation found between non-neighbor trial shells | Interpretation |
| --- | ---: | ---: | --- |
| Catalog · two direct spigots | 0.088684″ | 0.125000″ | Nominal witness |
| Revit A/B substitutions · same arrangement | −0.000505″ | 0.125000″ | Model overlap |
| Revit · third direct spigot, roll 0° | 0.002462″ | −0.004928″ | Screen unresolved |
| Revit · third direct spigot, roll −2° | 0.001889″ | 0.080064″ | Nominal witness with very little reserve |
| Revit · third direct spigot, roll −5° | −0.000644″ | 0.204846″ | Model overlap |

Each row recomputes all pipe lengths and the other rolls. A negative separation on the finite plane test is inconclusive. The modeled lip overlap is a separate dimensional result. None of these thousandths of an inch can settle a physical fit. The catalog and table are alternative nominal assumptions for B’s bends. Actual dimensions and molded angles need independent confirmation.

Try `/tandem.html?pin=b&join=600&drop=street` for a downstream alternative. The feed is now cuttable. The stud holes and the shower's held riser stay where they were. **Pin B’s straight feed too** removes this option. The remaining connection in the wall does not fix a collision at the main. Export is available only when the selected wall and downstream layouts both pass.

### Why the wall end changes the problem

Coordinates in inches, Y up. Supply a plumb 2″ pipe from (23.625, 4.6875, 1.75) down through a proposed 2⅝″ hole centered on the pipe in both the 1½″ plate and ¾″ deck. The nearest stud edge is 1.5625″ beyond that hole. The hole is 0.4375″ from each side of the plate. B enters the bay between X = 16.75 and 31.25. The deck underside is Y = 0, the lower joist edge Y = −9.25. The remaining branch must contain the original datum and tangent. No new joist opening.

A square bend misses the required direction by 1.19349°. Even a hypothetical rigid 88.80651° turn from plumb to grade cannot connect skew lines. The ⅜″ cross offset exceeds the ⅛″ pipe-to-bore radial space by ¼″ even if the wall stop could move inside the hole. Room from the deck top to the datum is 5.379157″ over 46.25″ in plan. The [hub-only bound](triple.md) needs at least 5.5545″ for the listed elbows, with full seats and the first hub below the deck. A larger range of [street bends](street.md) changes the bound. The Revit substitution keeps only the 319 → 326 → 326 prefix. Surviving this test does not by itself supply a route.

Use the [six-bend construction](street.md) with two 326 spigots seated directly upstream. For the alternate layout replace the last 324 with a third reversed 326. This fixes the last transverse distance to the 324 stop plus 1½″ to the tip. Rotate the second bend about its incoming axis. Turn the whole upstream pair around plumb until its exit makes 22½° with the first graded transverse leg. Solve that leg from X, the final feed from Z and the plumb cut from Y. Check all developed lengths, full stops, pitch, non-neighbor envelopes and the actual joist bay. The upper vent fittings stay above the B stop. Access, framing changes, trap and vent design for B, capacity and code checks remain open.

### Is the feed still one piece?

With a free feed the datum at Z = 48 lies inside one pipe. Its endpoints are the last elbow and either the 321 or the 600 stop. A held feed starts at the datum. Keep both exact ends, add a [Charlotte 100 coupling, DC-DWV April 2026 p. 11](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=11), and end the new cut ⅛″ upstream along the axis. That is the central stop width A. The ABS 2″ overall B is 1 13/16″, giving 27/32″ socket depth on each side under the symmetric drawing assumption. Do not substitute the bend's ¾″ depth. A free, accessible end on the held feed is assumed. This checks the final placement only.

```sh
node_modules/.bin/vite-node scripts/drop-b.ts | python3 -B scripts/drop_b_check.py
python3 -B scripts/drop_b_check.py reach-wall-main.json
python3 -B scripts/drop_b_viewer_check.py http://localhost:3000/tandem.html
```

Python reconstructs the six bends by transporting a frame from the wall. It checks seating, grade, face and center envelopes, the datum, the coupling if present and the full feed. For the downstream checks it measures a temporary subsegment from the datum. The saved geometry contains no splice there unless the coupling is present. All 162 generated packets replayed, 54 each for an unbroken longer feed, a held feed and a 600 tie. These are variations on one synthetic section.
