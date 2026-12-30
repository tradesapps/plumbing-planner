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

## Does B need all six bends?

Try `/tandem.html?case=clean&pin=b&feed=held&drop=near`. Keep the same wall, feed and opening. Switch to either **4 bends · catalog** option, then compare **4 bends · Revit**. The plan inset shows the two horizontal coordinates on the same scale. The gold dots are the intersections of the extended pipe axes.

| Dimensions for the bends in B | Up to 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- |
| Printed 2″ ABS | Excluded | Two witnesses | Unexamined | Witness |
| Revit substitutions | Excluded | Excluded | Excluded | Witness |

Count only elbows from the wall stop to the graded line. The 100 coupling on a held feed and downstream fittings are common to the alternatives. Use 319, 320, 321, 323, 324 and 326, the [specified stops, tips and angles](street.md), simple unbent pipe, full insertion, plain pipe at both ends, no two facing spigots, and no intervening adapter. Require the first hub entirely below the deck and fall of at least ¼″/ft for every segment. Permit every rigid roll and length. These conclusions do not apply to other fittings, different axes, use of the hole by the first hub, socket play, or unmeasured parts.

**Four is the minimum for the printed control.** The near miss uses 319 → 320 reversed → 324. Its first lip overlaps the underside by 0.009442655″. The same terminal is reached with 319 → 323 reversed → 324 → 324. The intermediate 4″ center spacing runs parallel to the feed. In plan the first turn sends the route beyond one of the terminal lines. Returning to the original axis gives a lip gap of 0.021473″ or 0.018364″ according to which side we used. The two cuts joining the last three fittings and the other straight cuts include their sockets. The first joint has direct spigot engagement.

### Exhausting the shorter printed chains

There are 3, 27 and 216 compatible oriented orders at lengths one through three. Let (x,y,z) denote lateral, **down** and forward direction cosines and g = 1/48. Every inch of developed length consumes y − gz of extra depth above straight grade. This is nonnegative even for backwards travel. Start with 5.379156996358521″ and deduct 46.25g, the ¾″ deck, the ¾″ first socket and the first setback. Ignore downstream length limits, wood and bodies for the negative test. This only enlarges the set being excluded.

One bend has insufficient turn. For the others the first down component is fixed. For three bends, split the second down component over its allowed interval. The dot product with the outlet determines the second forward component and its lateral magnitude follows from unit length. Reflect the two intermediate axes together to cover both signs of the wall offset. In the horizontal plane the first axis has a known magnitude and a known dot product with the second, giving at most two roots. For two bends use the outlet directly as the second direction.

Charge each required straight spacing before distributing spare depth. A direct mating has fixed length. Otherwise allow all the spare depth independently on each variable leg. Reject an interval only if it misses the angle, depth or lateral target even with this relaxation. [The TypeScript calculation](../src/pass/three-bound.ts) uses outward-rounded integer intervals and returns any unfinished orders explicitly. [Independent Python](../scripts/three_bound_check.py) uses intervals of pitch and relative heading, then projects the remaining depth to both lateral extremes.

Both methods still exclude all 246 at an extra 0.00944″ depth. At 0.00945″ both leave exactly the near-miss order open, and its replay clears the trial screen. This is a sensitivity check on a separate wall landing. No change to the held assembly is implied.

### Excluding four under the Revit substitutions

[The prefix calculation](../src/triple/headroom.ts) leaves only 319 → 326 reversed → 326 reversed. The two direct spacings are 2.81″ and 2.19″. At most 0.010697″ excess depth remains. The second intermediate down component is at least sin(7½°) and at most that value plus the remaining depth divided by 2.19. A fourth elbow would be at least 2.19″ farther, so the third down component is at most g plus the same increment.

The last intermediate axis must turn at least 22½° to the outlet. Its forward component is positive and at most cos(22½°) × √(1+g²). This forces sideways travel. For four bends, the dot product of intermediate axes two and three requires x₂x₃ > 0.00422, so those two legs cannot cancel each other. If the first leg opposes the second, their forward components must supply their horizontal dot product by themselves or better. Hence |x₁| ≤ 0.06528 in opposition. The resulting lower bounds on absolute lateral displacement exceed 0.599″ at three and 0.651″ at four. Only 0.375″ is required. The contradiction persists even allowing the entire ⅛″ radial hole space for shifting the inlet axis horizontally at the same Z.

[The independent rational check](../scripts/four_bound_check.py) enumerates all 1,947 compatible orders through four and establishes the weaker sufficient bound of more than ½″. The example four-bend assembly overlaps the deck by 0.19213″ using table substitutions. That one overlap alone would not establish the exclusion.

```sh
python3 -B scripts/three_bound_check.py  # mpmath 1.3
python3 -B scripts/four_bound_check.py
node_modules/.bin/vite-node scripts/drop-b.ts | python3 -B scripts/drop_b_check.py
```

The expanded replay includes 54 four-bend packets in addition to the original 162. It checks both handed layouts through the same downstream alternatives. All lengths are nominal. A claimed minimum in this experiment is conditional on the selected dimensions and part list.

### Checking the remaining five-bend question

Try `/tandem.html?case=clean&pin=b&feed=held&drop=five`. The upstream 319 and two reversed 326s are followed by 321 and a final reversed 326. The inlet hub overlaps the deck by just 0.000108023″. The larger screen leaves enough room between non-neighbor fittings. Compare with **6 bends · Revit · last street** at −2°. That alternative clears the model by 0.001889″.

**Six is the minimum for the table assumptions at this exact datum.** Retain the same restrictions as the four-bend comparison. The last pipe has to reach the datum at Z = 48, either within the continuous pipe or through the coupling. The starting elevation and the two end axes are fixed. Do not transfer the minimum to an existing installation. A tiny change in available depth can change it.

1. The four-bend calculation already requires the unique three-part prefix for any longer route at this depth. The first turn sets the first down component to ½. The three unknown down components after turns two, three and four have lower bounds sin(7½°), sin(gamma), sin(gamma) where gamma is atan(1/48). The remaining excess depth bounds each from above. For the fourth leg, every compatible fourth-to-fifth spacing is at least 2.19″.
2. Enumerate the 45 compatible oriented suffixes. Start from the fixed outlet and reconstruct the four preceding plan directions. Each horizontal dot product and squared length admits two roots at most. Fix one reflection at the outlet, compare both signed offsets, and include both choices at each preceding joint. No grid of angles.
3. Charge all required distances at their minimum depth cost. Each variable cut can use the whole leftover excess independently for a conservative test. When the excess cost per inch can be zero, total fall still bounds length. Every inch of axis consumes at least sin(gamma) of downward travel. Even giving a single extension the full remaining drop from the first corner to the datum is sufficient here.
4. Exclude only if every root misses the depth or lateral condition over its entire interval. Subdivide remaining boxes. Exhausting the budget, reaching the box width limit or leaving the range with one compulsory prefix gives no five-bend exclusion.

The [integer interval calculation](../src/pass/five-bound.ts) dismissed all 45 suffixes in 129 boxes. The [Python check](../scripts/five_bound_check.py) starts with wider bounds, adds plan angles with interval trigonometry and uses each axis’s vertical projection to cap its length. It independently dismisses all 45 in 93 boxes. Use `python3 -B scripts/five_bound_check.py` with mpmath 1.3. Both exclusions still hold at 0.00008″ more depth. At 0.00011″ more, both leave only 321 → reversed 326 open, and a separate construction fits. Python independently bounds the depth cost of that witness. This brackets a transition without asserting where the optimum occurs. The hypothetical deeper landing changes none of the saved assembly or pin data.

### Sensitivity to quarter bends

The main viewer retains its six named elbow families. A separate wider trial adds [Charlotte DC-DWV pp. 27–29](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=27) 2″ ABS 300 sanitary 90° (2¼″), 302 street (2 5/16″ stop, 3 3/16″ tip) and 304 long sweep (3¼″). Use these printed quarter-bend dimensions in both trials. Only the earlier six parts switch data sources.

An exact 90° turn from plumb has a level outlet, which cannot make the required ¼″/ft descent on its next segment. Keep those orders in the audit count and reject them on grade. Allow all compatible interior and final quarter bends. A last 90° turn can even point its incoming leg slightly backward. Its absolute forward component is bounded by the grade times its down component, so the previous bound on lateral travel remains conservative.

The results persist. All 835 compatible catalog orders through three are excluded. With table substitutions the independent check expands 9,740 orders through four. Only the same 319 and two reversed 326 prefix survives depth. All 101 compatible pairs of remaining fittings then fail at the fixed datum. At the deeper controls the same shorter examples remain open. Thus the narrower witnesses and the wider exclusions still bracket four and six respectively. This test treats a quarter bend as exactly 90°. It cannot exclude a molded pitch, another part, a relocated stop or a different connector convention. Actual suitability for drainage is a separate question.

```sh
npm test -- tests/pass/quarters.test.ts
python3 -B scripts/three_bound_check.py --quarters
python3 -B scripts/five_bound_check.py --quarters
```

### A hole fixes a circle, a glued drop fixes an axis

Try `/tandem.html?case=clean&pin=b&feed=held&drop=shift`. Toggle between the centered inlet and a loose pipe 3/64″ to the left. The opening center stays at (23.625, 1.75) in X and Z. Both ends of the B feed stay in place. The pipe OD leaves ⅛″ radial travel in the 2⅝″ hole, or 1/16″ after reserving a further 1/16″. This experiment varies X only. A centered glued pipe cannot take the shorter option.

| Inlet X shift | 319 → 323 → 326 first hub below deck | Radial clearance beyond reserve |
| --- | ---: | ---: |
| Centered | −0.030329″ | 0.062500″ |
| −1/32″ | +0.003105″ | 0.031250″ |
| −3/64″ | +0.020195″ | 0.015625″ |

The 45° and 22½° street elbows seat directly, both tips upstream. Their fixed center spacings are 3.375″ and 2.96875″. The first leg overshoots to the left. From the downstream axis, solve the second leg's Z component from the 22½° turn for each downward component. The 45° dot product and first leg's fixed ½ down component give two possible plan bearings. Use the overshooting root. Vary the second descent to match X. Trim the initial pipe and tail for the exact endpoints. Each displayed trial then goes through the full cuts-and-rolls replay and frame checks. The viewer's band approximates the grade and deck limits of this construction. It does not guarantee every clearance throughout the band.

The two independent bounds allow **every** X position in the opening. Only this order survives through three bends among 835 oriented catalog sequences. Positions less than 0.028386″ left or farther than 0.057994″ left are excluded, including all centered and rightward positions. Witnesses at 0.028387″ and 0.057993″ left bound the transition within a millionth of an inch in this calculation. That numeric precision is for testing the search. It says nothing about manufacturing or installation accuracy. The centered four-bend minimum stands. The demonstrated moved positions have a minimum of three.

Try `/tandem.html?case=clean&pin=b&feed=held&drop=slide` for the opposite result with table dimensions. Moving 1/32″ right gives five bends enough straight pipe between the hubs and a mere 0.00002151″ of deck clearance. The trial sphere at corner three extends 1½″ down the connecting pipe toward the inlet face of bend four, whose setback to the lip is 2¼″. Their spacing is below 3¾″. Requiring the full sphere to clear the face eliminates the remaining order for every X within ±⅛″. This is a consequence of that envelope. Without it, one of the 101 endings remains open. No physical collision claim follows. The six-bend control still works on center.

The two calculations switch only the target interval and the necessary distance to the fourth hub. The 3D screen and exports retain the original shell assumptions. Actual molded corners, spigot shoulders, whether a loose drop is available and the wall fixture above it remain unverified.

```sh
python3 -B scripts/travel_check.py --quarters
node_modules/.bin/vite-node scripts/drop-b.ts | python3 -B scripts/drop_b_check.py
npm test -- tests/pass/shift-b.test.ts
```

### Move along the bay too

Try `/tandem.html?case=clean&pin=b&feed=held&drop=disk`. Use the same opening, table takeoffs and full corner spheres. **1/32″ right** clears the deck and loses modeled clearance at the connector. **1/32″ forward** shortens the run and leaves 0.000543″ under the deck with 0.05492″ between the nearest non-mating shells. Both leave 1/32″ beyond the selected radial reserve. Moving both ways together still fails the corner check. A fixed centered stop permits none of these changes.

In the plan view the black dot is the checked inlet center. The outer circle represents all travel of a plumb pipe, with the inner dashed circle retaining the reserve. For each displayed second roll, the other rolls are solved first. Rightward movement reduces the length of leg three by the movement divided by its X component. The purple line is where the full corner just touches the next hub face. The deck limit is also linear. Shortening leg three saves its fall in excess of forward grade, and moving forward saves the movement divided by 48. The green region checks just those two inequalities. Select a position to run the full replay.

**How far from center do five bends become possible?** Under these assumptions the minimum movement is between 0.00450″ and 0.00470″. Do not round the displayed diagonal test onto the lower boundary.

- Cover the smaller disk in eight strips of absolute X. For each strip grant all movements up to the largest absolute X, plus the greatest forward travel at its inner edge. This overestimates available space. Use the same quarter-bend expansion as above. For an exclusion give each route the saved fall as additional depth in the fixed-run calculation. The depth terms only require lower bounds and the total-length cap grows more generous. Recheck the compulsory prefix and all suffixes. Eight successful exclusions are required. A pending box or budget stop keeps the result open.
- The independent calculation rounds strip boundaries to integer millionths and uses an upward integer square root. The TypeScript calculation uses outward binary intervals. Both exclude every ending in every strip. The full corner screen remains essential to this statement.
- At X +0.00091″, Z +0.00461″ and a 0.282° second roll, the five bends seat with 0.04045″ between the nearest trial shells and just 0.000000664″ below the deck. Both ends of the held feed remain fixed. That margin is useful for detecting software errors only. The larger 1/32″ forward trial is still too close to rely on without verifying the parts and site.

Use `python3 -B scripts/disk_check.py --quarters` for the independent exclusion and `npm test -- tests/pass/travel-disk.test.ts` for the two radii and interrupted calculation. The wall export records the fixed axis, actual stop, both movements, cuts, coupling, rolls and remaining reserve.

### Test the next crossing, above the plate

Open `/tandem.html?case=clean&pin=b&feed=held&drop=bridge`. This control continues the three-bend layout at −3/64″. Add a second ABS 100 coupling at the wall stop, with the same ⅛″ stop gap and 27/32″ sockets. The upper open end sits at Y = 54.75″ on that same plumb line. The viewer crops the studs at 43″. Assume the same clear bay continues above the crop. The shower vent stays exactly on its three-stud crossing.

**Why a separate B cannot pass in this bay.** Assume a continuous path for B with a swept ball of radius 1.1875″ throughout, distinct from A's 0.95″ radius vent. Constrain the complete path between the inside stud faces X = 12 and 26.5″ and between Z = 0 and 3.5″. For each X the vent has a definite height and depth. Along B, height relative to the vent at that X goes from negative to positive. Somewhere both centers share X and Y. Their Z separation there must be at least 2.1375″. Evaluate the most favorable vent depths over X from 13.1875″ to 25.3125″. B would require at least 1.25263″ behind the back plane or 1.64895″ beyond the front. Both are impossible in the original space. These are necessary amounts of added space, not sufficient allowances. The conclusion covers any bend count under the stated swept-radius condition. It does not cover a path outside the bay, a different diameter, a movable vent, arbitrary fitting bodies or a shared junction.

**Check an alternative.** Select **Add 2″ · offset 2″** or append `&space=extra`. The assumed opening behind the wall affects B only. Keep all lower cuts, the upper endpoint and both vent stops. A pair of 324 elbows steps B back, an upright passes the vent, then a second pair restores the original line. Each 22½° offset leg rises by the offset divided by tan(22½°). Keep its inner corners 6″ below and above the initial vent height. Subtract ½″ per elbow stop and check the two ¾″ seat lengths. The unconnected top cut terminates at the stated point.

| Extra depth | Offset | Result in the trial |
| ---: | ---: | --- |
| 1½″ | 2″ | Corner extends ¼″ outside |
| 2″ | 1¾″ | Pipes intersect by 0.10109″ |
| 2″ | 1⅞″ | 0.02388″ between pipes |
| 2″ | 2″ | 0.14886″ between pipes and ¼″ wall margin |

The gap uses the common normal of both axes. The independent replay instead minimizes distance to the projected vent and checks that the closest points are inside both pipes. Every other upper pipe and fitting is separated from the vent by height. The remaining fittings on A are outside this bay. The overlap of mating parts is intentional. Retain the lower checks and verify non-mating separation, cuts, adjacent angles, wall and stud limits. The additional space is hypothetical. No assumption of approved wall changes, a fixture, vent use, installation access or field fit.

```sh
node_modules/.bin/vite-node scripts/cross-b.ts | python3 -B scripts/cross_b_check.py
python3 -B scripts/cross_b_viewer_check.py http://localhost:3000/tandem.html
```

### How much rear space buys a crossing?

Use `/tandem.html?case=clean&pin=b&feed=held&drop=bridge&space=flat`. Compare **1 19/32″ · straight back** and **1 19/32″ · roll to fit**. Only the upper offset plane, connector lengths and their two vertical approaches change. Both endpoints, the lower pipe, the vent, the stud holes and the added depth are identical. B moves 1.41110″ toward the right stud and 1.83298″ back in the rolled case. The same movement reverses above the crossing.

| Added depth | Trial | Limiting result |
| ---: | --- | ---: |
| 1 9/16″ | Rolled | 0.00948″ short of envelope depth |
| 1 19/32″ | Straight back | 0.00736″ short at fixed X |
| 1 19/32″ | Rolled | 0.01077″ nominal gap |
| 1¾″ | Rolled | 0.08810″ nominal gap |

The earlier pipe-only bound remains in force. The stronger test adds two assumptions. Every virtual corner has a 1½″ sphere, and line segments between corners and stops retain a continuous 1.1875″ radius swept path. Apply the same inset rectangle to both fixed endpoints. Convexity confines all intervening axes to that rectangle. This does not describe every molded elbow.

Let the vent depth be z(x) with slope k > 0, and h = √(1 + k²). Project each point of B horizontally to the nearest point on the vent's plan line. The projected stations remain on the actual vent segment for this bay and these depths. As B goes from below to above the vent, it must match the elevation of its projected station somewhere. There, the true distance to that vent point equals the perpendicular plan distance. Passing in front cannot give 2.1375″ of separation. The best rear position anywhere in the rectangle has X = 25″ and depth 1½″ minus added space. Thus the added space must be at least

    1.5 + 2.1375 h − z(25) = 1.57198232″ approximately

Keeping the original X gives 1.60111298″ instead. When a positive gap m is needed to both stud and wall, retreat m from each extreme. Reserving m to the vent as well consumes (1 + k + h) m of added depth. The rolled trial splits the excess accordingly. The straight-back trial only uses (1 + h) m because X is fixed. Solve the roll by the bearing of the horizontal movement. Divide its length by tan(22½°) to obtain the rise of each offset. Check all hubs, wall planes, stud faces, vent, pipe overlaps, seat lengths and fall in the resulting assembly. The independent reconstruction checks the angular legs using their full cut lengths. The depth limit is specific to this model. Even a positive gap is not a construction tolerance.

### Hold two cuts and recover the roll

Open `/tandem.html?case=clean&pin=b&feed=held&drop=bridge&space=tape`. At 4¾″ on both offset pieces, the common roll window runs from about 33.0805° to 33.9200° toward the right stud. Whole degrees miss it. Pick **Nearest half degree**. The 33.5° solution uses the exact same cuts, but leaves only about 0.00867″ at the tightest limit. These two pieces are pre-cut and unglued. The vertical approach pipes are trimmed to the stops. The upper opening is still free.

A span of length L between two 324s has center distance L + 1″. Its plan radius r is (L + 1) sin(22½°). The horizontal move in the rear-right quadrant is (r sin θ, r cos θ), with the second coordinate pointing back. Three inequalities must hold at this 1 19/32″ chase depth.

- The stud limits rightward motion to 1.421875″.
- The back plane limits rearward motion to 1.84375″.
- Keep the common normal distance to the vent at least 2.1375″. Thus the backward movement plus k times the rightward movement must be at least 1.75 + 2.1375 h − z(23.578125).

Intersect the three closed angle intervals first. If one common interval exists, the nearest tick to its midpoint is sufficient to test for a tick inside. Every displayed choice goes through the full check. A representative miss with an empty intersection is illustrative only. Rejection applies to these matched pieces, pinned lines, offset plane convention and trial profiles. The end-to-end vertical equation contains the term 2(L + 1) cos(22½°), so the approach lengths cannot generally be rounded to binary fractions while preserving exact endpoints.

For cuts from 3⅞″ to 5⅛″ in sixteenths, 19 of the 21 matched pairs have a working continuous angle, 17 keep a half-degree mark, and 12 keep a whole degree. The [independent check](../scripts/tape_b_check.py) intersects the plan circle with lines, scans every permitted tick and replays each exported witness. Run `node_modules/.bin/vite-node scripts/tape-b.ts | python3 -B scripts/tape_b_check.py`.

### Does the last stroke fit?

Open `/tandem.html?case=clean&pin=b&feed=held&drop=bridge&space=seat`. Keep the 2″ extra space and 2″ offset. The lower 100 sleeve is already fixed and the upper pipe end remains open. The colored plate represents a hypothetical overhead obstruction. Adjust **Start → seated** to inspect movement. Export requires a successful stroke and the final position.

- At 13/16″ above the finished end, lowering one preassembled unit requires a 27/32″ stroke and misses by 1/32″. Its final static layout still fits.
- Choose **Top pipe last**. First seat the lower group, then start the top pipe at its socket face. This final ¾″ stroke leaves 1/16″ of headroom. At 11/16″ both orders miss. At ⅞″ either works.

The aligned group translates vertically. Its distance to either stud face, wall planes and all internal pairs is unchanged. The central upright still spans the vent and retains its common-normal clearance. Every other part can lose at most the stroke from its conservative height clearance. When the top pipe is absent the last corner envelope is the highest moving part. For the second movement only the vertical pipe translates, away from all earlier pieces except its intentional socket engagement. The greatest height is at the start of each stroke, so a sampled animation cannot miss an intermediate overhead conflict.

This starts with parts already aligned. The top pipe appears in its starting position halfway through the two-step playback. Neither access to those positions nor how to join, glue, support or inspect the assembly has been verified. This does not exclude other sequences.

```sh
node_modules/.bin/vite-node scripts/seat-b.ts | python3 -B scripts/seat_b_check.py
python3 -B scripts/seat_b_viewer_check.py http://localhost:3000/tandem.html
```

### Find a route across both branches

Use [the proposal viewer](../propose.html) at `/propose.html`. Compare Vent, Drop, Main and All on the same selection. The B station is a site input. Within that site both ends of B’s feed and diagonal remain fixed. A’s upper vent stays put while A can change its drain cuts and station. The original example uses an inclined shower, trial wall depth, printed B bends and two separate 601s.

At B station 115″ the first suggested option moves A from 111″ to 125.37775″. B moves left 3/64″ inside the same hole, leaving 1/64″ above the extra radial allowance. Five of twenty listed combinations pass with 1 19/32″ added behind the wall and 13/16″ overhead. They all roll the offset toward the stud and seat the top pipe last. Option 7 has the same finished shape as 8 but runs out of overhead by 1/32″. Option 6 misses the vent clearance. A centered inlet keeps three of twelve combinations. These are counts of geometry and seating choices. The same final shape can appear under two orders.

The search enumerates the centered pair of four-bend overshoots and the six-bend lower route. A loose inlet also permits printed three-bend routes shifted left 1/32″ or 3/64″. Each has a straight-back or rolled four-bend upper offset recalculated from the selected inlet. The free top follows its axis. A blocked offset skips the stroke test. Passing choices rank by lower bend count, then the smallest of selected modeled gaps. This score is for comparing options only. It omits fitting profile uncertainty and does not establish field tolerance. Final seating assumes parts are already staged.

Set the budget to one to see a stopped search. Try 1½″ rear space for a complete miss within this menu. No extra space gives a separate swept-pipe obstruction inside this bay. At station 132″ the join is undecided, while 134″ rules out the specified two-wye arrangement by length. None of these conclusions rules out other bays, joins, or fitting arrangements. Export rebuilds only a passing selection and records the search limits.

The separate Python calculation predicts each trial using projected rear-wall distance, overhead lift and available main length. It then reconstructs both branches and checks the held endpoints on every positive export. The 204 synthetic requests include repeated shapes and different budgets.

```sh
node_modules/.bin/vite-node scripts/propose.ts | python3 -B scripts/propose_check.py
python3 -B scripts/propose_viewer_check.py http://localhost:3000/propose.html
```

### Keep both ends of the upper B pipe

In the starting proposal, pin option 8’s top pipe, then set **B at the hole** to **Centered**. Top shows the retained pipe in blue. It spans heights 43.57825″ through 54.75″. A straight copy of the original mirrored offset would end 3/64″ sideways from that pin. In the centered menu, option 4 holds the feed, diagonal, vent and both upper stops. Its offset cuts are 4.97082″ and 5.04475″ with 10.99902″ between them. The nominal lengths used internally are unrounded.

Retain the first two corners. Set the fourth ½″ below the pinned pipe start. Use the difference in plan from the central upright to that fourth corner to get the new upper roll. Its vertical rise is the plan distance divided by tan(22½°). Subtract the rise to locate the third corner, then recheck all four turns, cuts, clearances and seating.

**Already installed** keeps the top pipe in place during assembly too. For one rigid section between a fixed lower sleeve and the fixed pipe, an aligned start outside both sockets requires a displacement of at least +27/32″ and at most −¾″ at the same time. Those constraints disagree by 1 19/32″. The three centered shapes still fit in place. The axial movement fails in this order. That says nothing about a split assembly or a different connection.

The Python check walks forward from the lower sleeve and back from the original top stop. It compares each answer with the exact top pipe and feed from its source option. These are synthetic position and stroke checks only.

```sh
node_modules/.bin/vite-node scripts/pin-top.ts | python3 -B scripts/pin_top_check.py
```

### An open-front insert between installed ends

Use `/propose.html?case=splice` or pin the initial top pipe, center B and mark the top installed. Compare **Both stubs** with **Insert** at 3″, then at 9″. Scrub the motion to see which sleeves need access first. The ordinary route download stays disabled. The display tests an additional geometric hypothesis. It provides no installation approval.

[Charlotte DC-DWV p. 25](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=25) shows overall length L = 1 13/16″ for a 2″ ABS 130. [TM-PL p. 64](https://www.charlottepipe.com/uploads/documents/technical/TM-PL.pdf#page=64) describes a nonpressure repair with full-length parking on one pipe and a half-length mark on the other. These references do not establish the exterior profile, field fit or permission to use two in this new layout.

Model two sleeves of assumed 3″ OD. Split the lower upright with a loose insert of length P. Both seams are exact butt contacts with **zero axial slack** for entry. The lower stub begins 27/32″ high, the remaining upper assembly ¾″ low. Their start positions are separate if P ≥ 1 19/32″. The top pipe stays fixed. Both groups translate only along Y. Horizontal distances are invariant, the central riser still spans the vent, and the other vertical gaps lose at most ¾″ on the upper assembly. The lower stub remains below the first elbow.

After those strokes, the open +Z face gives a lateral path into the bay, restricted between the lower sleeve face and a slab 2¾″ below the first elbow center. A sleeve parked on a stub enters through the empty gap before the insert. The insert carries any remaining sleeves. A full sleeve travels half its length to center over its seam. A sleeve parked on the insert requires L/2 outside its seam for the final position. A sleeve parked on a stub requires L. Subtract those two exterior reservations from the available slab height for the maximum P. Minimum P is L for the two final half lengths or 2L for two sleeves parked together on the insert. Traveling sleeves remain ordered since their axial positions interpolate linearly between separated extremes.

The default centered example therefore admits 1.8125″ through 7.94703″ with both stubs used and 3.625″ through 9.75953″ with both sleeves on the insert. A miss near the top of a range concerns this conservative slab. End contact, assumed sliding, initial staging, real joint dimensions, support, adhesive, hand clearance and permission remain unresolved. The aligned upper and lower groups are assumed to be present at the start. The exposed wall front is open throughout.

```sh
node_modules/.bin/vite-node scripts/infill.ts | python3 -B scripts/infill_check.py
python3 -B scripts/infill_viewer_check.py http://localhost:3000/propose.html
```

### Can two 601 barrels fit closer together?

Open `/propose.html?case=barrels`. Toggle **Check flat barrel ends**. Station B stays at 132″. Holding the same B feed and diagonal, the second check selects A at 140.93436″. The shared cut is 3.93630″ with 0.93630″ exposed. Five full proposals remain with the original loose inlet, depth and overhead controls. At B = 133⅜″ the reserved space remains undecided. At B = 134″ the seated lengths alone fail.

This extra trial applies only where the original test is inconclusive. The geometry is a hypothesis about exterior shape. Each barrel is a cylinder of radius R = 2¼″ from −5.62″ to +2.38″ relative to its wye center on the inclined main. Cover each feed, elbow and side connection by the feed and diagonal segments swept by spheres of radius R, including the corners. Require ¼″ clearance between the two assemblies, including the parallel barrel faces. Per-branch checks and intended socket contacts stay as before. Actual molded profiles and access remain open.

The two main axes share a line. Both diagonals are coplanar with it, make the same true 45° angle and run in the same direction. Let D be the center separation along the main. These projections give lower bounds on surface gaps for the entire cross comparison.

| Parts | Bound in inches |
| --- | --- |
| Main barrels, along main | D − 8 |
| A feed against B, across main | (A diagonal span − B diagonal span) / √2 − 2R |
| A diagonal against B feed and diagonal, normal to diagonal | D / √2 − 2R |
| A barrel against B feed and diagonal, along main | D − 5.62 − R |
| A diagonal against B barrel, normal to diagonal | (D − 2.38 − R) / √2 − R |

The feed rays extend upstream from their turns. Projecting B's feed onto the normal facing A's diagonal puts its closest point at its turn. In the last comparison the flat end confines the barrel to the lip plane. Its radius projects by R / √2. The full radius remains on A’s swept branch. This accounts for the improvement over the original coarse test. At 8¼″ all five bounds meet the target. The new witness splits surplus equally between further separation and the spare main tail. Exact threshold and numerical ambiguity stay undecided in this search.

On 97 positions spaced 1/32″ from 131″ to 134″, the first test found 9. The flat-ended trial added 67. Eight stayed open and 13 lacked length. The Python check projects the exported axes into their common plane and computes finite segment and rectangle edge distances. It independently reconstructed all 380 positive controls. These are repeated synthetic site variants.

```sh
node_modules/.bin/vite-node scripts/flat-main.ts | python3 -B scripts/flat_main_check.py
python3 -B scripts/flat_viewer_check.py http://localhost:3000/propose.html
```

### What if the missing clearance is tiny?

Open `/propose.html?case=reserve`. This uses both 601s, exact seats, a held feed and diagonal, and a flat-ended trial barrel on each wye. The displayed ¼″ is a chosen spacing target between trial envelopes. It is not a determination about code or workmanship.

At B = 133⅜″, place A at its downstream limit. The final cut is 1½″, leaving no spare length at that end. There is 0.24730552″ between the two lip faces. Five options pass the other modeled screens, but each misses the chosen gap by 0.00269448″. They appear separately and cannot be exported as solutions. Adding 1/32″ to the tail increases the deficit to 0.03394448″.

At B = 133½″ the same initial gap falls to 0.12227840″. Reserving ⅛″ for the tail would now leave the hub spacing **0.00272160″ short of the seated lengths themselves**. Changing the spacing preference cannot create the missing length. The visible correction is a counterfactual change along the main and its plan projection. No pinned pipe is shifted.

At fixed B, every additional inch of tail costs exactly an inch of inter-wye length. The largest gap occurs at minimum tail. All five projection bounds increase monotonically with station spacing. In the 8″ to 8¼″ region the barrel gap is the smallest. Inspecting any such exception requires a positive modeled gap. Touching or short seats stop this inspection. With 17 tail choices per unresolved station, the independent check found 72 positive gaps below target and 64 insufficient seated lengths in 136 cases. No measured accuracy or general absence of routes follows.

```sh
node_modules/.bin/vite-node scripts/reserve.ts | python3 -B scripts/reserve_check.py
python3 -B scripts/reserve_viewer_check.py http://localhost:3000/propose.html
```

### Does the 601 reference change the answer?

Open `/propose.html?case=source`. This is a separate main calculation. The scene and export still use the original lookup. [Both Charlotte references](stack.md) give 5″ along the 3 × 3 × 2 ABS barrel. The April 2026 drawing on p. 52 gives 13/16″ downstream and 4 21/32″ to the side stop. The 2019 SmartBIM lookup gives 0.88″ and 4.63″. The two values from each source stay paired.

At B = 133⅜″ with the shortest tail, copying the printed wye into the pinned design would shift the B diagonal stop by 0.02625″. There is no angular or axial joint play. Selecting **Compare new diagonal cuts** keeps B’s incoming feed fixed but explicitly allows both diagonals and A’s feed to change. B’s diagonal changes from 13.66973″ to 13.64348″. The printed main then exceeds the ¼″ trial target by 0.06480552″ where the lookup missed it by 0.00269448″. This says nothing about which installed fitting is present.

Let S be the developed main length downstream of the first wye center. Deduct the first downstream setback, 3″ of inter-wye seating, the second 5″ barrel, and 1½″ plus any extra tail. That leaves the face gap. The second downstream setback cancels because the other end of the barrel moves with it. Here S allows at most 0.87730552″ for the first downstream setback if the face target must hold. At B = 134″ both sources still fall short even without the extra gap.

The independent check walks the receiving main from its start and reconstructs both incoming cuts and turns. Of 585 station and tail variants, changing the reference with new cuts moved 27 across the seat threshold and 27 across the reserve threshold. These controls compare dimensional hypotheses. Field tolerances remain unknown.

```sh
node_modules/.bin/vite-node scripts/wye-source.ts | python3 -B scripts/wye_source_check.py
python3 -B scripts/wye_source_viewer_check.py http://localhost:3000/propose.html
```

### Recut the vent without moving the riser

Open `/share.html`. Both ends of the plumb riser stay put, as do the stack axis, the six faces of three stud holes and both ends of B’s feed and diagonal. A’s branch elevation is free. The upstream pipe on B is seated last with 13/16″ available overhead. The example uses the inclined shower, 323 stack turn, four lower bends and the rolled four-bend crossing above the plate.

At 1.571″ added wall depth, **Hold** keeps A’s 4⅝″ connector. Its vent blocks B. Release it and select 1/16″ steps. Two cuts clear wood and B but lose part of the extra ⅛″ diameter at a stud. At 1/512″, seven samples clear both checks and 47 miss only the allowance. The best sampled cut of 4.580078125″ leaves just 0.00017558″ at the crossing. That precision is useful for challenging a search algorithm. It offers no practical construction reserve. At 1 19/32″ added depth the original vent can stay.

The strip checks 4⅜″ through 4⅞″. Each sample recomputes the vent, its elliptical sections at both faces of each stud and B’s crossing. Best sample maximizes the smaller of the stud allowance and B’s crossing margin. Inspect a near miss to see the deficit. Only passing samples enable download. The export reconstructs the selection and includes the original pins. The extra space, access for assembly, envelope shapes and use as a vent remain assumptions.

The independent replay checks 1,542 samples across six depths. It reconstructs all 350 physically clear examples including allowance exceptions, using the same frozen references throughout.

```sh
node_modules/.bin/vite-node scripts/vent-choice.ts | python3 -B scripts/vent_choice_check.py
python3 -B scripts/share_viewer_check.py http://localhost:3000/share.html
```

### Between marks in the shared wall

Try `/share.html?depth=1.570609`. Even 257 marks fail the full allowance check. The continuous search finds 4.578857421875″ between marks. **Limit to 1 per check** leaves an open calculation. Resume, compare Original to Show recovered cut, then download the recovered assembly. With the vent held, there is a single permitted cut.

The thresholds below concern two synthetic envelopes. They describe additional wall depth, in inches. The final digits challenge the algorithm, far beyond field precision.

| Test | All cuts excluded here | First nearby replay | First depth required by any 1/512″ mark |
|---|---:|---:|---:|
| Wood clearance only | 1.567856 | 1.567857 | 1.56791302 |
| Extra ⅛″ diameter | 1.570608 | 1.570609 | 1.57064523 |

The check covers every connector length from 4⅜″ to 4⅞″ for this fixed upper hand and terminal assembly. The 1½″ corner balls limit the crossing upright to X between 13½″ and 25″. The vent spans the bay with positive plan slope k. Its nearest point in plan falls within the straight run. The maximum rear separation perpendicular to it is (Z at 25″ + added depth − 1½″) / √(1 + k²). The front side is too shallow even at X = 13½″. The upright and vent radii sum to 2.1375″. The test rejects intervals whose outward-rounded maximum separation cannot reach that distance, or whose tilted pipe at a stud necessarily violates the selected target. A passing midpoint must also reproduce the whole selected crossing and seating sequence. A surviving interval without a replay at the size or effort limit stays unfinished.

The separate Python check uses angles to enclose the vent axis and recomputes exclusions with mpmath 1.3.0. Across ten depths and two targets it replayed twelve solutions and independently covered all eight exclusions in 384 intervals. Other stack turns, profiles, vent paths and placement sequences remain outside this comparison.

```sh
node_modules/.bin/vite-node scripts/vent-between.ts | python3 -B scripts/vent_between_check.py
```

### Commit once despite uncertain site readings

Open `/share.html?depth=1.59375&reading=64&hold=1`. **Nominal layout** chooses the rolled offset for the center reading. At the shallowest permitted depth that assembly would hit the rear plane by about 0.00485″. **Plan for error** keeps A’s original vent, chooses B for the shallowest plane before assembly and leaves about 0.00304″ there. The plate, riser and both ends of the B feed and diagonal stay put. The export records the nominal depth and the depth actually used to lay out the pipes.

The error value is an input to a synthetic test. It bounds each hole’s center movement in a disk in the face plane. A shift translates both faces together. It also bounds an independent error in rear wall depth. There is no socket play. A single fixed geometry must work for **every** permitted reading. For a circular opening, translating the center by up to r can increase the greatest distance to the tilted pipe by exactly r. The upper bound is the triangle inequality. Moving the center directly away from a farthest point attains it. Reduce the bore radius by r and test B at the shallowest rear plane. Any deeper plane adds space.

At 1⅝″ extra depth and 1/32″ reading error, one layout keeps the wood clear but cannot guarantee the extra diameter. At 1.571″ and 1/64″, no common layout clears the wood and rear plane in this family even though the center readings alone admit a route. A precise survey could still allow one. Assembly sequence, other dimensions and the fitting envelopes are unchanged assumptions.

The independent audit checks 40 combinations, including 60 reconstructed layouts and 40 excluded targets. Both selections at 1 19/32″ and 1/64″ recover the full target by planning for the shallow wall. The two selections use the same site with and without the vent pin.

```sh
node_modules/.bin/vite-node scripts/vent-survey.ts | python3 -B scripts/vent_survey_check.py
python3 -B scripts/vent_survey_viewer_check.py http://localhost:3000/share.html
```

### What changes when B is already glued?

Open `/branch.html`. The installation reference has 1.573″ extra depth and was chosen for a 4.58203125″ connector on A. It fixes all ten stops of B’s upper offset in addition to the lower pins. Change A’s stack junction height while keeping the wye center fixed in plan. The wye can still turn on the vertical stack.

At the original 35.437196″ junction elevation, the 1:48 vent and the fixed upright overlap by about 0.000142″. **B unbuilt** allows a new offset with roughly 0.000504″ between pipes at that same elevation. With **B glued**, **Nearest fit** lowers the proposed junction by 1/64″ and leaves about 0.000529″ at the crossing. This is the closest of 17 displayed marks. The original junction cannot move if already installed. The tiny differences test rigid geometry and give no assurance of real clearance.

In this hand both diagonal contributions point the same way. Let U be the connector cut plus 2.26″ and 5.32″, H the distance to the stack in plan, c = √½, f = c(√2305 − 1)/48, and b² = ½ − f². Above the first bend the elevation gain is

    c U + (√(H² − b² U²) − f U) / 48.

The derivative stays above 0.68 on the supported cut range. Invert it by bisection and replay the wye center in all three coordinates. Test the finite middle upright against the projected vent station. Bound the other pieces using the largest change in vent elevation at either edge of the bay. Only the movable B example checks the staged B strokes. A’s installation sequence remains open.

The independent check ran 129 heights under both pin states. It reconstructed angles and evaluated stud faces and the finite crossing. The 258 results include 44 conditional passes, 66 allowance-only, 60 wood conflicts and 88 pipe conflicts. A wood conflict is listed first when both conflicts occur.

```sh
node_modules/.bin/vite-node scripts/fixed-b.ts | python3 -B scripts/fixed_b_check.py
python3 -B scripts/branch_viewer_check.py http://localhost:3000/branch.html
```

### Keep the original junction, change the grade

Open `/branch.html?case=rise` and compare **Reset to ¼″** with **Try best rise**. At the original junction with B glued, 18 of 21 sampled vent rises from 0.250″ through 0.260″ per foot work. At 0.257″ per foot the vent clears B by 0.00639058″ and keeps 0.00718836″ beyond its stud allowance. The unchanged B to rear plane gap is still only 0.00113662″. The connector cut becomes 4.58737467″. Both ends of the riser, all six bore faces, the stack center in XYZ and all ten B stops stay put.

The score compares the smaller of the vent crossing and remaining stud allowance among the 21 samples. It ignores the constant B to rear plane gap. A's end fitting is free to turn around the vertical stack before installation. The winning sample changes the wye bearing by about 0.141°, moving its side stop 0.00599″. This is a different part pose, with no joint flex or socket play.

For pitch p in inches per foot substitute r = p/12 for 1/48 in the height equation and use f = c(√(1+r²) − r). Verify the direction, both diagonal dot products, six faces and new stack center. Independent replay over 714 mark and pin combinations found 130 full passes, 302 allowance-only, 224 wood and 58 crossing conflicts. No sampling failure is an exclusion over all pitches.

```sh
node_modules/.bin/vite-node scripts/fixed-b.ts --rise | python3 -B scripts/fixed_b_check.py --rise
python3 -B scripts/branch_viewer_check.py http://localhost:3000/branch.html
```

### Pin the wye as well

Open `/branch.html?case=pin`. Compare **Original pin** and **Rotated pin** with B glued. The wye center is identical. Its branch axis and the seat at the end of the branch differ. Each choice represents a separate installation. Releasing the wye restores the height and pitch controls.

There are two possible roll relationships. The connector diagonal and the wye diagonal both rise at 45°. Each makes 45° with the vent. Their plan bearings must therefore agree or reflect across the vent bearing. For vertical direction cosine s on the vent, the angle φ between the projected vent and wye satisfies cos φ = (1 − s)/√(1 − s²). Over the selected grade range φ is positive and 2φ is acute. With opposite hands, the displacement from the first 45° corner to the final 323 corner combines positive lengths at φ and 2φ from the branch heading. Its sideways to forward ratio must reach at least tan φ. The original hand gives a ratio of 0.18553, below the floor of about 0.206.

For equal bearings the diagonal is the known unit vector u. Project the corner displacement D onto u. The component normal to u has length N. The vent contributes N in each direction, so the center spacing of the initial pair is D·u − N. Subtract 2.26″ for the connector cut. The remaining vector fixes the vent direction. This leaves a single candidate for this pinned port pair and fitting arrangement. At the original bearing it overlaps B. The rotated pin permits the 0.257″ per foot solution.

An independent triangle reconstruction checked 357 synthetic port frames using the sine law. It agreed with the primary projection and verified the three passing downloads. An open mirror hand or an unsupported branch must stay unresolved. This result cannot rule out another fitting sequence.

```sh
node_modules/.bin/vite-node scripts/wye-pin.ts | python3 -B scripts/wye_pin_check.py
python3 -B scripts/wye_pin_viewer_check.py http://localhost:3000/branch.html
```

### Would a longer loose riser solve the installed pinch?

Under **Original pin** with B glued, open **Would a different riser cut help?** The panel tests changing the riser’s upper stop by up to ⅛″ before installation. The lower stop stays put. This calculation leaves the 3D reference alone and never exports a near miss.

A 1/64″ longer riser clears B by 0.000368″ but forces 0.249828″ per foot. Across the modeled corner span that is a 0.000638″ fall shortfall. The nominal length meets the slope and instead overlaps B by 0.000142″. Neither number describes a known field tolerance.

For this pair of 45s and the original 323 terminal, the mirror hand stays excluded because vertical changes do not change the plan ratio. Outward interval subdivision over the common hand visited 251 intervals. Every final interval either misses the required slope or puts the closest point within both finite pieces at a conflicting separation. A work limit leaves unexamined intervals open.

The separate pitch-space calculation starts at the fixed last corner. Raising the grade increases the vent bearing θ in this hand. The perpendicular distance to B is (Z − z) cos θ + (x − X) sin θ, with X,Z the corner coordinates and x,z the B upright coordinates. It is positive and decreasing over these angles. The closest stations stay inside both straight spans. Even the most favorable grade leaves the modeled overlap. The companion check also reconstructs 129 changes in riser cut by the sine law.

```sh
node_modules/.bin/vite-node scripts/lift.ts | python3 -B scripts/lift_check.py
python3 -B scripts/lift_viewer_check.py http://localhost:3000/branch.html
```

### Could extra turns get around the installed upright?

Open `/branch.html?case=turn`. The top view moves a trial elbow independently of the installed reference. Select **Rotated pin** to see the alternative installation with a passing straight run. **B unbuilt** removes the installed-pipe argument.

Work backwards from the 323 seated directly in the original wye. A straight at 0.25–0.26″/ft must go through the last stud before it turns. Assume a continuous 0.95″ radius about its axis and a ball of radius 1.25″ centered at each virtual turn. B’s vertical section has radius 1.1875″. These are explicit constraints of the trial geometry. A molded fitting could have a different profile.

One heading misses the circular opening at the center plane. For the other heading, a straight extending back to X = 24.6″ includes the point nearest B. That point and the corresponding height lie inside the two finite runs. Even at the most favorable pitch the modeled overlap is 0.0001422″. If the first turn intervenes earlier, its center is between X = 24.6″ and 25.841522″. This bound allows a spherical cap inside the bore. Its circular section at the stud face must fit inside radius 1.0625″. Hence the center stays at least √(1.25² − 1.0625²) from X = 26.5″. Everywhere in this band the corner ball intersects B.

Outward interval checks cover both headings and the full stated grade range. The Python comparison uses monotone angles and checks the rotated layout independently. No number of turns upstream of the stud changes this specific obstruction. The argument leaves other terminal assemblies and passages open. An unfinished coverage check alone says nothing about a route.

```sh
node_modules/.bin/vite-node scripts/tail-block.ts | python3 -B scripts/tail_block_check.py
python3 -B scripts/tail_block_viewer_check.py http://localhost:3000/branch.html
```

### Can a different order of elbows get through?

Open `/branch.html?case=orders`. Select a row to see the minimum rise each first fitting consumes, working back from the installed 601 socket. The black line is the most rise available, allowing the center to touch the bottom of the last opening after subtracting the pipe radius.

This comparison keeps the preceding straight-through-stud and trial profile assumptions. It requires at least ¼″ per horizontal foot of rise toward the stack along every leg and full seats. Only 1½″ 321, 323, 324 and 326 elbows and straight pipe are in scope. Either street orientation can be used. Two hubs need at least 2 × 0.687″ of cut pipe, unlike ends seat directly, and two spigots cannot meet. The study uses Revit table lengths.

- The wye branch alone is too steep. A 45° hub connection uses at least 2.504″ along that branch. A 22½° turn still needs another bend to head through the hole. Even the direct 326 uses at least 1.25 sin 45° + 1.75 sin 22½° of rise. That exceeds the available 1.54712″ upper bound by over 0.00646″.
- Only a direct 323 survives. A straight from there is covered above. Any intervening turn in the stack bay must have its center at X ≥ 28 + √(1.25² − 1.0625²). Allowing the spherical cap inside the bore favors a path. After reserving rise from the center plane to that X, the next leg has vertical component below 0.07917 because its minimum length is 2.38″.
- The 45° cone gives two bearings. One puts the next center past the allowed wall depth. The other points nearly along X. At the two stud faces a center can move at most 0.1125″ each way over 1.5″ of wood. Even with that tilt, the angle between the leg and the bore passage is less than 21.39°. A single intervening elbow needs at least 22½°.
- With two or more intervening elbows, the first two legs cannot reverse X. The second is at least 1.75″ long. Its centers differ by at most 1″ in depth and 0.21776″ in height. These two legs together need over 3.739″ along X, with less than 3.643″ available. More upstream turns cannot change that requirement.

This excludes this fitting set in this synthetic bay at the original pin. The rotated installation checks the opposite outcome with the same stack center. No assumptions about unmeasured molded profiles, other ports or field suitability follow from either result.

```sh
node_modules/.bin/vite-node scripts/order-block.ts | python3 -B scripts/order_block_check.py
python3 -B scripts/order_block_viewer_check.py http://localhost:3000/branch.html
```

### Does the result depend on a bulky elbow?

Open `/branch.html?case=profiles`. This sensitivity check removes the artificial 0.26″/ft ceiling. The two stud faces alone limit the center's vertical travel to 0.225″ over at least 1.5″ horizontally. Thus no axis steeper than 1.8″/ft can pass. In this original orientation even 0.31″/ft misses the center plane for the otherwise favorable bearing. The interval calculation covers both bearings from 0.25 to 1.8″/ft. The Python calculation separates the monotone bearings at 0.31 and checks the finite upright directly.

To test smaller corner balls, use the distance from the first bend center to the third. For two consecutive spacings d and e turning by θ, its square is d² + e² + 2de cos θ. For each permitted middle bend, take the shortest seated spacings. Bound the change in depth using the **known** first center, then subtract the squared depth and height bounds before taking the square root. This lower bound on X survives changes in depth that defeat the separate leg bounds.

| Trial radius | Through stud and past B | Two or more turns on stack side | Overall at original pin |
|---|---|---|---|
| 1¼″ | excluded | excluded | excluded |
| 1 3/16″ | excluded | excluded | excluded |
| 1 5/32″ | unresolved | excluded | unresolved |
| 1⅛″ | unresolved | unresolved | unresolved |

The lone intervening turn fails the angle test in all four rows. The rotated installation survives all four. Only the calculation varies. The scene still depicts the original envelopes. A smaller ball weakens what we can exclude. It does not establish a working offset. Use the same commands as above to reproduce all four rows.

### Pin two pieces on the same proposal

Open `/locked.html`. Pin vent A and drop B on the initial route. Select the 1.571″ tighter rear space. The pinned vent leaves the rolled crossing 0.00098232″ short. Release **only** vent A. The new route holds the lower wall connection, including the first pipe from (23.578125, 4.6875, 1.75) to (23.578125, −0.77019524732, 1.75). It changes A's connector from 4.625″ to 4.5859375″ and adjusts the loose stack branch height. The saved layouts agree exactly on the lower B assembly, both ends of the feed, diagonal and riser, and all three stud holes.

Switch to **1/32″ marks only**. The same five lower choices would all miss a full allowance with only these marks. Switch back to recover the passing cut. At 1.57″ the example has a physical passage with an allowance shortfall. At 1.567″ even that option disappears from the menu. Only a screened result enables the download. The tiny margins test the model's sensitivity.

- 3a and 3b shift the loose plumb drop within the same hole. 4L and 4R start at the same top point but end at different stops, so pinning that pipe distinguishes them. 6 keeps the longer chain.
- For each lower arrangement the upper offset either stays directly behind B or rolls toward the stud. The top remains loose and seats last. The two arm pins are independent. Release is explicit and holds last for the session.
- Each group offers one representative per lower choice and upper offset. Prefer the largest minimum across the vent allowance, deck gap, B drop allowance, rear wall, stud and crossing. A tie favors fewer bends, then the smaller change from the nominal cut. This ranks tested examples only. The continuous option uses the shared-wall search for an additional connector cut when available. It does not optimize the full cut range or exhaust fitting orders.
- Each download regenerates the chosen option from the settings and checks both held endpoints. The geometry is a synthetic demonstration, with the earlier assumptions on the inclined shower, framing ends, proposed openings, terminal directions, access, joint profiles and vent use.

The Python check recomputes the radial support at six bore faces, the two crossing choices, every displayed passing combination and the exported endpoints. It repeats all five drop pins, the loose drop, both vent states and both methods at five wall depths.

```sh
node_modules/.bin/vite-node scripts/locked.ts | python3 -B scripts/locked_check.py
python3 -B scripts/locked_viewer_check.py http://localhost:3000/locked.html
```

### How much allowance is left?

On `/locked.html` keep B pinned, leave A free, choose 1.57″, and click **How much clearance can I keep?** The existing stud holes and the true 1.9″ vent diameter stay fixed. The requested allowance is ⅛″ on **diameter**. The calculation tests an enlarged pipe at each stud face. The true pipe alone is checked against B. A smaller allowance cannot authorize cutting or certify a layout.

At 1.57″ extra depth, a 4.558399200439453″ connector keeps 0.0978851318359375″ of extra diameter. No cut in the continuous 4⅜–4⅞″ range in this orientation can keep 0.09789276123046875″ for the trial crossing. A cut on the 1/32″ grid had suggested a much larger loss. The range concerns the best extra diameter for the specific rear crossing. The physical pipe and the upper stack plan location stay fixed in size and plan respectively. The loose link moves the upper run and stack branch height.

For each proposed diameter, the interval calculation filters cuts against the most favorable B crossing and the required ellipse support in all six faces. A verified lower bound needs a real cut and replay. An upper bound can decrease only after the entire cut interval has been excluded. An unfinished check keeps both prior bounds unchanged. At 1.568″ the interval remains wider than at 1.57″. At 1.567″ even the bare pipe is excluded in this model. No change to the acceptance threshold or exported routes.

```sh
node_modules/.bin/vite-node scripts/extra-diameter.ts | python3 -B scripts/extra_diameter_check.py
```

### Replay the coupled pin trials

In `/locked.html?case=P02-2` look at the crossing, then the stud and drop
views. The three comparison buttons reset to the same measured depth and
the same pipe through the deck. Both pins block the crossing. Free only
the vent at marked cuts and the pipe clears but loses stud allowance.
The finer search can meet it at 4.5859375″. The model keeps the same holes,
shower riser, lower B stops, feed and diagonal. The wye can move vertically
and rotate at fixed stack X/Z. No socket play.

P10-3 finds only an allowance exception after going between marks.
P01-4 remains blocked in this family. P02-1 permits holding both pieces.
Use the selector to replay any of the [125 frozen inputs](../tests/pass/pins).
Cases are synthetic and share one site. The on-screen depth readout rounds
to eight decimal places. Every search keeps the original input value.

**Download layout** saves a full choice. In a fresh copy of the same viewer,
**Open layout** restores the selection, depth, search mode and both stops
of each pinned piece. Files are read locally. The viewer regenerates every
field of the packet and checks the JSON values exactly before replacing
anything. Files from other demos or with changed values, including possible
floating point differences on another runtime, may be rejected. This checks
agreement with the model, not provenance. An exception or conflict cannot
be saved as a clear layout.

### What changes when A can rise more steeply?

Start at `/locked.html?case=P01-4`. The ¼″/ft comparison stays blocked even
with A released. Keep B pinned. Select the finer search and then 0.26″/ft
under **Vent rise per foot**. The route now clears. Pinning this vent also
locks its grade. Changing a grade rotates the rigid assembly and can require
a different wye position. The viewer reports the stack movement relative
to the same connector cut at ¼″/ft. It never bends a socket.

An independent replay found all 125 synthetic walls pass in the wider family
with one marked connector length (4 19/32″) at 0.26″/ft, including the 25
previously blocked and the 36 previously short on allowance. At this cut,
the wye center rises 0.03722″ compared with ¼″/ft. The smallest B-to-vent
gap across those replays is 0.000499″ rounded. These wall depths deliberately
cluster around the original limit. The result does not transfer to a glued
stack, a measured job or a construction tolerance. The original ¼″/ft score
remains in tests/pass/pins.

```
node_modules/.bin/vite-node scripts/pin-trials.ts > /tmp/held.ndjson
node_modules/.bin/vite-node scripts/grade-pins.ts | python3 -B scripts/grade_pins_check.py /tmp/held.ndjson
python3 -B scripts/grade_pins_viewer_check.py http://localhost:3000/locked.html
```

For each selected grade, interval bounds use rise divided by the length of
the hypotenuse of the 12″ run and that rise. Projection into the horizontal
plane uses the run divided by the same length. Subdivision varies the cut at
the chosen grade. A failed setting leaves other slopes open.

### Only the wye can turn at the original elevation

In `/locked.html?case=P02-2`, choose **Hold stack height · allow rotation**.
Both through stops remain fixed at the original junction. The side socket moves.
The controls now pin the resulting vent and drop. Open a downloaded comparison
to regenerate both the original and changed placements before accepting the file.
P01-4 illustrates the difference between this constraint and the loose stack.
Rotation alone leaves an allowance exception. Allowing the connection to rise
can meet the full target.

For the same-hand rigid 321 pair into the 323 and wye, let U be the sum
of the two diagonal center spacings. Then U = cut + 2.26 + 5.32. Let L be
the horizontal span, H the vertical rise after the first takeoff, r the
rise per inch, c = √½, f = c(√(1+r²) − r) and b² = ½ − f². The remaining
straight has horizontal length √(L² − b²U²) − fU. Consequently

    H = (c − rf)U + r√(L² − b²U²).

The smaller quadratic root gives U. The larger root would require negative
remaining projected length. Subdivide the grade from ¼ to 0.26 inches per
foot using outward intervals for that root. Clip only on necessary reach or
clearance tests. Replay an actual cut before reporting a fit. A stopped
search leaves its open intervals undecided. With bearing fixed as well,
projecting the first-to-third corner displacement along the diagonal and
subtracting the perpendicular distance uniquely recovers the original
spacing for this hand.

Of 125 synthetic cases, 20 already met full allowance with the original
bearing. Keeping height but allowing rotation produced 94 full placements
and 31 with bare clearance only. The ¼″/ft free-height search and this
rotatable fixed-height search cover different choices. 58 full successes
overlap. 36 work only in this second comparison and six only in the first.
Independently recomputing the horizontal projection in Python instead of
solving a quadratic covered the 31 full-allowance exclusions in 213 grade
intervals. All 125 physical assemblies replayed. The worst displacement
of a main run stop was below 3e-14″ from numerical roundoff. No joint play.

```
node_modules/.bin/vite-node scripts/pin-trials.ts > /tmp/held.ndjson
node_modules/.bin/vite-node scripts/run-stops.ts | python3 -B scripts/run_stops_check.py /tmp/held.ndjson
python3 -B scripts/run_stops_viewer_check.py http://localhost:3000/locked.html
```

### One layout across uncertain readings

Choose `/locked.html?case=P03-4` then **Hold stack height · allow rotation**
and **Test measurement error**. The nominal 3D selection and export stay
unchanged. Each comparison row can choose a different cut, grade and offset.
Within a row the *same* rigid parts must work for every allowed reading.

Here the back wall can be 1/32″ closer than the stated depth. Each stud
bore center can be displaced radially up to 1/64″ in its face plane, with
the same displacement at both faces of a hole. These are synthetic stress
values. No socket movement, adverse bearing change, diameter tolerance or
framing permission is assumed. All other geometry stays nominal.

The rear clearance is worst with the nearest wall, so construct the offset
in that contracted bay. At each face the maximum distance to a bore center
can increase by exactly 1/64″ by shifting the center directly away from the
farthest point of the projected pipe. A pass must therefore keep this much
extra radial margin at every face. The same bound must hold for wood at
the bore edges. Recheck both stack run stops, B's selected lower pipe and
the final strokes.

| Proposed extra space above each trial | Full allowance | Bare clearance only | No single physical layout across readings |
| --- | ---: | ---: | ---: |
| None | 0 | 0 | 125 |
| 1/32″ | 35 | 90 | 0 |
| 1/16″ | 45 | 80 | 0 |

In all 80 remaining exceptions the full-allowance interval exclusion
succeeds even with the rear crossing test omitted. Extra depth alone cannot
fix those at the original stack height with this fitting order. A failed
guarantee allows some individual measurements to work. It does not establish
a field obstruction. P02-2 illustrates the depth-independent limit.

Independent projection and angular checks covered 3,858 intervals and
replayed 250 placements against the contracted walls. The largest geometric
residual was below 3e-13″. No budget stops occurred.

```
node_modules/.bin/vite-node scripts/pin-trials.ts > /tmp/held.ndjson
node_modules/.bin/vite-node scripts/run-survey.ts | python3 -B scripts/run_survey_check.py /tmp/held.ndjson
python3 -B scripts/run_survey_viewer_check.py http://localhost:3000/locked.html
```

### Height marks on a loose stack

After the measurement comparison, choose **Try a loose wye on 1/64″ marks**.
Keep the +1/16″ space proposal and the same two error bounds. Release both
run stops together so the stack wye can translate and rotate. Test the
original elevation, then both signs at each distance through ±1/16″.
Subdivide grade and solve the cut at each mark. Only call the first passing
distance nearest if both signs at every smaller distance were resolved.
The measurement comparison does not change the nominal layout or authorize
moving an installed stack.

| Nearest successful height mark | Frozen inputs |
| --- | ---: |
| Lower 2/64″ | 5 |
| Lower 1/64″ | 30 |
| Keep height | 45 |
| Raise 1/64″ | 20 |
| Raise 2/64″ | 5 |
| Raise 3/64″ | 20 |

P02-2 moves down one mark. P01-4 moves up three. P03-4 stays in place.
All 125 synthetic cases now have a full witness under these specific errors.
This is a minimum over tested marks only. Intermediate elevations may need
less movement. These nominal numbers omit molded shape, seat and placement
errors. No physical validation is implied.

```
node_modules/.bin/vite-node scripts/height-marks.ts | python3 -B scripts/height_marks_check.py /tmp/held.ndjson
```

Use the same held input file as the survey study. Independent interval checks
covered 2,330 grade boxes. All 125 full placements replayed with worst
residual below 3e-13″.
