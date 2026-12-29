# Two-bend reach study · #28

The input datum is the center of the first inlet **face**, at the origin, pointing down. World Z is up. All coordinates are inches. A roll rotates a dry joint around the entering pipe axis. No bend angle changes. This is a geometry study. It does not certify drainage, fit through framing, field tolerances or code compliance.

## Bench check

Open [Measure a pair of elbows](/?demo=bench) or choose it in Examples. **Example** contains simulated readings. **My readings** keeps a separate draft in this tab, including unfinished fractions. Use **Export** to keep a completed record and **Open** to compare it again. The sheet never reads or changes the accepted lab job.

[Print both blank sheets](reach/bench-sheets.pdf) or choose a pair and use Print. Each sheet is a measuring guide. Do not use the sketch as a scale template.

![A simulated 45° pair compared with full seating and the measured gap](reach/bench.png)

### What to record

1. Confirm the markings on two matching Charlotte Pipe 2″ ABS hub × hub elbows, either 321 (45°) or 324 (22.5°). Record the assembly condition, date and part IDs. Measure the full connector **A** end to end before assembly. Leave a reading unknown if it is inaccessible. Do not substitute a planned value.
2. Set the bends in one plane with the free ends parallel and pointing in the same flow direction. Check with straightedges at two stations. An out-of-plane or nonparallel assembly needs a different test. Keep a dry fit distinct from a completed assembly. Do not force a dry joint to the stop.
3. Measure **B** along the exposed pipe between hub lips. Total insertion is A − B. This does not identify the individual depths. If independently known from marks on the connector, enter one or both under **Seat marks & notes**.
4. Trace both open centerlines and both open face planes with a square. Record **C** perpendicular between the axes and **D** along the inlet axis between face planes. Exclude extensions. Give a conservative absolute error for each reading, including alignment, transfer and rounding. The sheet applies the same bound to all dimensions. Zero asks for exact agreement up to floating point roundoff.

### How to read the comparison

The [catalog audit](#dimension-audit) gives a face leg F of 2.25″ for 321 and 1.25″ for 324. The nominal full-depth gap is A − 1.5″. At a possible gap g the offset is (2F + g) sin θ and advance is 2F + (2F + g) cos θ. A negative nominal gap implies overlapping faces. Differences are reading minus prediction.

Both outlet readings must admit the **same** gap within the bounds for B, cut and any seat marks. Expand **Which gaps fit the readings?** to compare three tests.

- **Dry fit** uses Charlotte Pipe’s [Plastics Technical and Installation Manual, Nov 16, 2026, p. 57, step 4](https://www.charlottepipe.com/uploads/documents/technical/TM-PL.pdf#page=57). The light-pressure range of ½ to ⅔ of hub depth corresponds to ⅜″ to ½″ on **each** nominal ¾″ seat. Two unequal marks can have a plausible sum and still violate the individual ranges.
- **Assembled** compares both seats at their nominal stops, based on the same manual, p. 58, step 8. Dry engagement and completed insertion differ. Do not shorten the permanent cut to compensate for a dry-fit discrepancy.
- **Geometry only** permits 0 to ¾″ at each end to diagnose seating effects. This mathematical envelope does not specify acceptable engagement. None of the tests establishes joint safety or verifies a physical part against its catalog dimensions.

The CLI reports the general geometric outcome separately from `conditionCompatible`. The latter checks the selected assembly condition. When individual marks are missing, a compatible result means some split could fit, without claiming the actual split.

Run `npm run --silent reach -- examples/bench.json` or substitute the exported file. The example has A = 4½″, B = 3⅝″, C = 5¾″, D = 10¼″ and ±1/32″ on each. Both open-end residuals are +0.44670″ assuming full seating and +0.00476″ using the visible gap. The common gap spans 3.59375″ to 3.65625″. The total hidden length at the central readings is ⅞″. There is no evidence for splitting that equally.

For a counterexample, leave A and the uncertainty alone, change B to 3¼″, C to 5½″ and D to 10″. One gap explains the geometry but requires too much combined insertion for the manufacturer’s dry-fit reference. The worksheet flags the difference. Both sets of readings are synthetic.

### Compare in 3D

From the [bench worksheet](/?demo=bench), select **Compare in 3D**. Drag to orbit or choose **Front** or **Iso**. The orange ring marks the independently entered open face. Switch between **Using gap** and **Full depth** to change which model is solid. The violet elbow shows the alternate prediction. Neither model moves the first elbow or changes the physical cut. The worksheet and exports also work without WebGL.

![How much of the outlet discrepancy comes from seating?](reach/bench-preview.png)

The 45° example holds the 4½″ cut. Its simulated dry gap is 3⅝″. The same cut at both nominal stops leaves 3″ visible. The second elbow therefore moves ⅝″ along the connector, reducing offset and advance by 0.44194″ each. The dry reading lies 0.00673″ from the model using the visible gap and 0.63173″ from the fully seated prediction. These distances compare center points. They are not installation tolerances.

The CLI `faces` object uses the lab frame. In front view C increases rightward and D downward, so the reading is [C, 0, −D]. `toFull` is the full-depth prediction minus the visible-gap prediction. A negative nominal gap leaves `full` and `toFull` null. The preview is limited to the lab’s 12″ gap range and a 36″ radius around the inlet. Numeric checks stay available outside that view. The drawing shows the outside of the pipe, without guessing how much is hidden at each end. No preview is saved to a lab job.

### Compare two setups

[Try the paired example](/?demo=bench&case=compare) or run `npm run --silent reach -- examples/bench-change.json`. Both examples are simulations. Use two different dry connector lengths with the same elbows in the same order, or records already taken before and after final assembly. Keep the open axes parallel, recheck the face planes and keep the measuring direction the same.

1. Enter or open the first record. Choose **Keep as first** under **Compare two setups**. The upper form is still editable.
2. Enter or open the second record. The comparison always subtracts first from second. Negative values mean a decrease. A pair with incompatible models is blocked. Example and observation records are separate.
3. Choose **Export both** for one replayable file. **Export** in the header saves just the current record. Opening a pair restores both readings. Use **Release first** when changing fittings.

An increase of 4″ in exposed pipe at 45° predicts 2.82843″ more offset and advance. The example records 2.8125″ for each, a difference of −0.01593″ per axis. All readings allow a common change between 3.9375″ and 4.0625″. Change the second offset to 8″ to see the overlap disappear.

![The two outlet distances imply overlapping changes in the connector gap](reach/bench-change.png)

This test uses the change in B and projections along C and D. Fixed fitting lengths cancel. It does not depend on the socket depth or the cut. The possible change from each dimension is its second interval minus its first. Divide the offset range by sin θ and the advance range by cos θ. Intersect all three ranges. If the visible gaps could be identical, a compatible result is inconclusive. A common bias in both measurements can cancel too. The two independent checks above the plot still matter.

## Pin and solve the rest

**Start with `/?demo=remainder`.** This tab has its own save. The first elbow is already installed, the connector is loose and the last bend can still rotate. The remembered point and direction come from a separate socket-by-socket calculation. The solver does not receive the desired roll.

1. Choose **Compare single cuts**. Under **Closest single change**, select **Connector · 7″**. Try **See insertion**. The 7″ piece has two ¾″ insertions, leaving 5½″ visible. The free end is still 1.657″ away and points 13.124° off target.
2. Choose **Place pipe**, then **Pin** in the part inspector. Reload. The connector and everything upstream stay fixed.
3. Choose **Solve last roll**. The outlet pipe is still 6¾″ long, including ¾″ in its socket. Only the final elbow rotates, from 60° to 94.75°. Compare the blue previous pose and the solid result. Save to retain the new turn. Pinning saved the earlier state separately.
4. For the negative control, restart. Select **Connector** and change the full cut to **6.875″**. Place, pin and solve again. This time the outlet stays ⅛″ short along the connector at every roll. The tool keeps the pin and the original pose. A turn cannot correct a length error along its own axis.

![After reloading a pinned connector and turning the last elbow](reach/remainder.png)

[Phone view after solving the last roll](reach/remainder-phone.png)

The ordinary lab offers **Solve last roll** when an end is remembered, the connector itself is pinned or installed, and the last elbow and outlet are free. It holds every cut. The solver's numerical replay thresholds are 0.01″ and 0.1°. They are not construction allowances. This nominal exercise leaves the trap link level and does not certify slope, clearance, assembly access or code compliance.

### Reproduce the dry fit

Run `npm run --silent reach -- examples/remainder.json` to replay the placement, pin and solve without a browser. The fixture stores the exact projected cut, displayed as 7″. Append a final `{"type":"sockets"}` command to inspect seated pipe ends, or replace the commands with `[{"type":"nearestPiece"}]` to regenerate the recommendations. See [socket coordinates](#locate-the-socket-stops), [single changes](#which-single-cut-gets-closest) and [drawing datums](#dimension-audit).

The independent reference uses the 22.5° pair, trap heading 0°, first roll 0°, 1″ exposed trap link, 5½″ gap, final roll 94.75° and 6″ exposed outlet. The [test](../tests/reach-last-roll.test.ts) reconstructs the endpoint and direction from the returned pose using the [independent walk](../tests/reach/reference.ts). It also checks a connector ⅛″ short and one ¼″ long.

## First visit

Open **Examples** beside **Fixed pipe end** in the main lab. Each example opens in a separate tab. The **Examples** button in the three-cut explorer opens the same list.

1. **Try pinning a falling pair** (`/?demo=fall`). Pick a teal point and choose **Apply & pin first elbow**. Change only the second roll and compare the two assemblies.
2. **Compare bends at one outlet** (`/?demo=sweep&case=pairs`). Keep the end fixed while swapping two different pairs. Compare the connector grade and cuts.
3. **Solve a copy of the saved job** (`/?demo=sweep&case=job`). Start from a saved rigid trap with an outlet pipe. Bring the accepted pose back through the lab’s guarded Open command.

The other groups cover point and direction targets, cut and fall constraints, and examples missed by angular sampling. These are nominal 2″ ABS assemblies. The rigid trap link is level. Check body clearance, grading, installation access and actual part dimensions independently.

![Examples organized by task](reach/start-examples.png)

## Dimension audit

[Revit table check for both 2″ ABS elbows](reach/bim.md) found a 0.19″ difference in 324 A. The lab retains the ABS catalog value pending confirmation.

[Charlotte Pipe DC-DWV](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), updated April 7, 2026. Checked the 2-inch ABS rows and the extension lines of the original figures. Local reference SHA-256 80e0682c02b0b58de6ab75b32940f73a845cfd0e9ab52989fb8358f4195736fb. Verify critical dimensions with the manufacturer. Values below are catalog nominal.

|Printed page|Datum|Inches|
|---|---|---:|
|10, ABS hub C|Face to socket stop|0.750|
|32, 321 A|45° theoretical intersection to stop, each leg|1.500|
|33, 324 A|22.5° theoretical intersection to stop, each leg|0.500|
|57, 706 X A|Vertical inlet axis to horizontal outlet stop|6 19/32|
|57, 706 X B, C|Outlet axis and inlet stop above common low centerline|4.750, 2.250|

The hub end of A lines up with the inner shoulder. Treating A as the entire face leg and subtracting a depth derived from a coupling would erase the 324 leg. Face leg F = A + 0.75. For exposed pipe g, cut = g + 1.50 assuming full insertion. Between intersections D = 2F + g. The solver reports g as signed spare length above touching faces. Real hub exteriors, sweep radii, trap body and available installation movement are schematic. No allowance for assembly access is implied.

For a parallel pair with 3 inches showing, the cut is 4.5. For 321 the centers are 7.5 apart. At 45° the lateral offset is 7.5 / √2 = 5.30330 and axial drop is 4.5 + 5.30330 = 9.80330. For 324 they are 5.5 apart. The offset is 5.5 sin(π/8) = 2.10476 and drop is 2.5 + 5.5 cos(π/8) = 7.58134.

For the rigid 706 X the outlet face is 7.34375 out and 4.75 − 2.25 − 0.75 = 1.75 above the inlet face. By default a separate 1-inch visible joiner (2.5 cut) connects to the elbow inlet, 8.34375 out. The whole dry trap can rotate about the vertical inlet. The figure alone does not establish independent internal swivel geometry.

## Try it

Run `npm ci` then `npm run dev`. Open the root page. Orbit by dragging and use the wheel to zoom. The camera buttons refit the view. Try the following in a fresh profile.

1. Pick a teal dot. The orange ring and stem specify a point and axis. Solve, then pin the first elbow. With the second roll at zero the circular locus becomes a line of reachable points. Use **Change length → Solve connection**. The previous pose is blue. **Rotate 45° → Solve connection** should leave the accepted assembly untouched and report the miss.
2. Save and reload. Release the pin to change the first roll. Select **Roll × gap** to compare a set of rings. Every map shows a slice through the available parameters. Unvaried parameters stay fixed. The dots represent samples only. Numerical target entry uses absolute XYZ in inches plus a direction vector. The solver normalizes the vector.
3. Add the rigid trap. Sweep its rotation. Pinning the connector still leaves the second roll free. Recording a part as Installed holds the assembly from the inlet up through that part, including its incoming joint. The downstream outlet stays usable. **Correct** converts Installed to a pin after confirmation. Release that pin separately to allow movement.
4. A lock change saves the current assembly locally. Use **Save** for other edits. **Export** and **Open** use version 4 assembly JSON. Versions 1–3 load with prior locks intact. Absent pipe extensions remain absent. When storage is unavailable, keep a file copy. Each part's position in the chain is its persistent ID. Replacing a session through Open cannot change an existing lock.

[Offset](reach/offset.png) · [Pinned overlay](reach/pinned.png) · [Roll × gap](reach/surface.png) · [Trap](reach/trap.png) · [Mobile](reach/mobile.png)

## Reproduce a placement without a browser

Run `npm run --silent reach -- examples/offset.json > offset-result.json` and open the result in a fresh workspace. For a manual comparison set the 45° pair to first roll 0°, second roll 0° and gap 3 in, pin the first elbow and solve Change length. The final pose is (0°, 0°, 6 in) with the first pin set. A command file accepts an optional exported session in `start`. The target is [x,y,z,dx,dy,dz]. Commands apply in order to an isolated copy. Replay can place, pin or solve. It cannot release a lock, correct an installation or write to browser storage.

## Inverse construction and checks

The solver works on the selected bend family. Strip off the two outer face legs along the given inlet and target axes. The vector between bend intersections determines the roll and the gap. Recover the second roll from the target direction in the intermediate frame. For a free trap heading, the fixed first leg and the bend-center distance form a triangle at the known bend angle. Its positive root gives that distance and up to two horizontal headings. Replay each candidate against the target. A sample grid never gates this calculation.

Run `npm test`. The twelve independent targets in tests/reach/reference.ts use axis rotations and a walk between socket stops, with no engine imports. Only the family, lock constraints and output point and direction enter the inverse solve. The test independently reconstructs returned poses. This exercises the equations against nominal data, not tolerances of manufactured parts. The map round-trips are separate internal consistency checks.

## Fixed pipe end

[Issue #29](https://github.com/tradesapps/plumbing-planner/issues/29) adds a straight cut pipe after the second elbow. Try **4″ × 14″** in a fresh workspace. Click each row to preview. Cancel leaves the assembly alone. Apply fit accepts the selected pose, then Save keeps it across reloads. Pin the first elbow, choose **Compare with outlet pipe** and **Extend 1″**. The outlet length increases by one inch and the other bend family is unavailable. Installing the outlet locks that last cut as well.

| Pair | Connector cut | Exposed connector | Outlet cut | Exposed outlet |
|---|---:|---:|---:|---:|
| [45°](reach/compare45.png) | 2.657 | 1.157 | 6.250 | 5.500 |
| [22.5°](reach/compare22.png) | 9.453 | 7.953 | 2.593 | 1.843 |

Both reach (4, 0, −14) pointing down. The first pair needs a shorter connector, the second leaves more exposed pipe at the tightest spot. Each connector includes two socket depths. The outlet is measured to a free cut end with one insertion only. A receiving fitting would require its own datum. The minimum shown includes the current trap link when present. It measures straight length only. Body clearance, assembly access, material tolerance and code checks remain outside this study.

For a custom point use **Edit point and direction → Compare with outlet pipe**. Comparison holds the inlet including any trap rotation. Let H run from the first bend intersection to the target, u be the unit target axis, a the bend angle and F the face leg. The intermediate direction makes angle a with u, so D = |H × u| / sin(a) is the distance between intersections. Exposed lengths are D − 2F and H·u − D cos(a) − F. Screen for a 0–12 in connector gap and a positive outlet up to 36 in, then solve the remaining rolls and verify the resulting pose within 0.01 in and 0.1°. An unavailable option addresses only this family and these bounds.

Run `npm run --silent reach -- examples/compare.json` to list both fits. Supply `"select": 22.5` on a compare command to accept that family and continue. Run `npm run --silent reach -- examples/pinned-outlet.json` to reproduce the [pinned extension](reach/extended.png). Replay tests reconstruct 12 independent pipe ends from the reference socket walk and a 2.375 in extension. Unit tests also cover the hand offsets, locks, migration and negative gaps.

## Sliding an offset

[Issue #30](https://github.com/tradesapps/plumbing-planner/issues/30) adds a second free cut at the input. Both endpoints are fixed in space while you choose the station of the first elbow. In a fresh workspace, press **Try 4″ × 14″ → Slide bends between fixed ends**. Drag the slider or enter a decimal. **Balance** splits the exposed length evenly. The three cuts are inlet, connector, outlet, in that order.

[Balanced](reach/balanced.png) · [Shifted](reach/shifted.png) · [First elbow pinned](reach/fixed.png) · [Phone](reach/slide-mobile.png)

For parallel downward axes, drop h, lateral offset r and equal angles a, the exposed length left to split is S = h − 2F − r cot(a). Inlet exposure x can vary continuously from max(0.25, S − 36) to min(36, S − 0.25). Outlet exposure is S − x. Add 0.75 in to each for its cut. The connector cut remains constant. These outer pipe limits are experimental. The existing connector bounds, rolls, locks and replay checks also apply.

With the sample, 45° gives x = 0.25–5.25 inches, whereas 22.5° gives x = 0.25–1.593146 inches. Try 45° at 0.71875, apply, then pin the first elbow. **Compare with outlet pipe → Extend 1″** changes the outlet cut from 5.53125 to 6.53125 inches. The pinned inlet stays fixed. Cancel leaves the previous assembly intact. A pin on a bare inlet prevents adding a new upstream pipe. Remove the free inlet before adding a trap.

Run `npm run --silent reach -- examples/slide.json` for this pinned comparison. To list the available ranges only, use a single command with type `slide` and target `[4,0,-14,0,0,-1]`. Optional `station` specifies x. Optional `select` accepts an angle for subsequent commands. The straight cuts each have one free end. This mode only covers downward parallel pipes with no trap. It represents the dry layout before installation, with schematic body shapes and no assembly access check.

## Rolled offsets between nonparallel ends

[Issue #31](https://github.com/tradesapps/plumbing-planner/issues/31) · [45°](reach/rolled-45.png) · [22.5°](reach/rolled-22.png) · [Phone](reach/rolled-phone.png)

Choose **Try rolled** in a fresh workspace. Switch between the two rows and orbit to see how the middle pipe changes. Both ends keep the same location and direction. For a custom target use **Edit point and direction → Compare with outlet pipe → Solve both end cuts**. For a replay run `npm run --silent reach -- examples/rolled.json`. Adding `"select": 45` to the ends command returns an accepted assembly suitable for Open.

| Two bends | First roll | Second roll | Inlet cut | Connector cut | Outlet cut | Shortest exposure |
|---|---:|---:|---:|---:|---:|---:|
| 45° | 30° | 45° | 6.750 | 2.250 | 5.750 | 0.750 |
| 22.5° | 56.409° | 90° | 3.435 | 11.675 | 2.435 | 1.685 |

The angles in the last row include a 90° joint rotation around the pipe. Both molded elbows still turn 22.5°. The input came from a separate socket walk with 45° elbows and exposures of 6, 0.75 and 5 inches. The solver receives just the endpoint and axis. The independent test uses the three reported cuts minus their socket insertions and both recovered rolls to reconstruct each alternative. Pin the first elbow after applying the 45° solution, then extend the target by one inch. Only the outlet cut increases, to 6.750 inches.

Let i and u be unit inlet and outlet directions. The middle direction v must satisfy v·i = v·u = c, with c = cos(a) for the chosen bend. For nonparallel axes let n be the unit normal to their plane, k = c/(1+i·u), and q² = 1−2ck. Then v = k(i+u) ± q n. Project the target displacement P onto n. A positive center distance D selects a single sign and D = |P·n|/q. Decompose the remainder in the i,u basis and subtract F + kD from each coefficient to obtain the two exposed lengths. The original forward model verifies the point and axis after enforcing locks and cut bounds.

For downward parallel axes the ends command uses the sliding interval. This version treats horizontal components of the unit outlet up to 1e−10 as parallel when pointing down. Values between that and 1e−7 are unresolved. Near maximum deflection, q² approaches zero and the finite inverse cannot determine D reliably. For q² ≤ 1e−12 the result stays unresolved unless the cosine matches the full turn within 1e−14. The full turn uses the range calculation below. Unsupported inputs carry a reason. These examples use a downward inlet. For a fixed trap use its outlet frame as described below.

## Right-angle turn with two 45° elbows

[Issue #32](https://github.com/tradesapps/plumbing-planner/issues/32) · [Balanced](reach/corner.png) · [Shifted](reach/corner-shift.png)

Choose **90° corner**. The second fitting rolls 180° around the connector, putting both bends in the same plane. The outer pipes point down and right. Both outer pipes get longer as the middle piece gets shorter. Move the slider, try **Maximize minimum**, then apply a position. Marking the inlet installed fixes this station. Compare again and extend the target 1 in to change only the outlet. Run `npm run --silent reach -- examples/corner.json` to reproduce the comparison. The optional `station` field sets the exposed inlet in inches.

The end is 12 in out and 12 in down. Each outer exposure is 12 − 2.25 − D/√2. D is the distance between elbow intersections, including both 2.25 in hub legs. At D = 4.5 the connector has zero exposure and the inlet shows 6.568019 in. The lower limit is 0.25 in from the outer-pipe study bound. The largest possible minimum exposure is 3.847457 in on all three pieces, with cuts of 4.597457 / 5.347457 / 4.597457 in. This measures exposed length only. It cannot establish access for gluing or clearance around the bodies.

More generally, at an axis change of twice the bend angle the middle direction is the angle bisector. For end displacement A i + B u, let x be inlet exposure, k = 1/(2 cos(a)), and T = A − F − 2kF. The three exposures are x, (T − x)/k, and x + B − A. Intersect their allowed ranges before choosing x. The shorter outer piece grows as x increases and the connector shrinks. Their crossing, clamped to the interval, maximizes the shortest piece. Pins restrict the interval first. An off-plane displacement cannot use this coplanar solution. The same calculation covers 22.5° pairs at a 45° axis change.

## Solving from a fixed trap

[Issue #33](https://github.com/tradesapps/plumbing-planner/issues/33) · [Sliding trap link](reach/trap-link.png) · [Rolled pair](reach/trap-roll.png)

In a fresh workspace choose **Add trap**. Set **Trap → Pin** or **Installed** to hold its heading. Choose **Try 4″ × 14″** and move the slider. The trap stays put while the elbow pair moves. Apply, then pin **Trap link** to keep the chosen position. **Compare with outlet pipe → Extend 1″** can still lengthen the free end. **Try rolled** and **90° corner** also start at the current trap outlet. Numerical targets are always absolute world coordinates. The direct solver can still turn an unlocked trap. The examples and end-cut comparison hold the selected heading.

At zero heading the trap outlet center is (7.34375, 0, 1.75), pointing along +X. The sample end is (21.34375, 4, 1.75) with the same direction. In the balanced 45° case the link shows 2.75 in and seats 0.75 in at **each** end, so cut 4.25 in. The connector cut is 2.657 in. The outlet also shows 2.75 in but seats at only one end, so cut 3.50 in.

Run `npm run --silent reach -- examples/trap-link.json`. With a trap, the field `lead` holds the exposed trap link. Prior saves with the implicit 1 in link load with that length explicit. A lock up through the trap permits link changes. A lock up through the link or first elbow holds the link length. Use the `ends` command for trap cases. The older `slide` command remains for bare vertical inputs.

The inverse uses the face before the link as its origin. It projects point displacement and direction onto the trap’s downward, lateral and backward axes, solves locally, then checks the full assembly in world coordinates. The independent tests walk the three cuts at four headings with parallel, rolled and full-turn bends. The trap is a rigid nominal 706 X. The shape is schematic and no internal swivel or construction approval is assumed.

## Comparing free trap headings

[Issue #34](https://github.com/tradesapps/plumbing-planner/issues/34) · [Heading plot](reach/headings.png) · [Phone](reach/headings-phone.png)

Choose **Add trap → Try rolled → Explore trap rotation** in a fresh workspace. The target stays in the same world coordinates. Pick a dot or step through the ranked list. Dot height represents the shortest exposed straight piece. The two colors distinguish equal 45° and equal 22.5° pairs. The orange ring marks the selected option. Compare its three cuts and two rolls with the other family at the same heading. Apply to accept the selected assembly, or cancel. A pin or installation anywhere in the chain holds the trap heading.

Run `npm run --silent reach -- examples/headings.json`. The default one-degree grid includes 360 headings plus the existing heading, exact outlet bearing, directions where the angle between the axes equals twice the bend, and the bearing to the endpoint for vertical outlets. Duplicates are counted once. Each successful family at each heading contributes one representative, including the available interval for cases with sliding freedom. An optional one-based `rank` applies an entry. Choose the same `step` when reproducing a rank.

For the planted tilted outlet, 366 directions yield 25 alternatives. At −1° with the 22.5° pair the shortest exposed piece is 1.812 in. At quarter-degree resolution 1,446 directions yield 102 alternatives. The best tested minimum is 1.881 in at −0.75°. The independent socket walk checks all 25 original results and off-grid alignments. A sample sweep does not settle the intervening angles, global maximum, material tolerances, collision, grade or access.

## Finding a fit between samples

[Issue #35](https://github.com/tradesapps/plumbing-planner/issues/35) · [Narrow fit](reach/narrow.png) · [Heading ranges](reach/refined.png)

In a fresh workspace, choose **Add trap → Try a fit missed by ¼° steps → Search between samples**. The quarter-degree test returns zero fits. The independent planted solution uses a trap at 13.125°, two 45° elbows with 10° and 45° rolls, 0.26 in of exposed pipe at each end, and just 0.01 in of connector showing. This is deliberately tight geometry for testing the search. Do not infer body clearance or room to assemble it.

Run `npm run --silent reach -- examples/narrow.json`. The command takes the target and a starting heading of zero. The known pose is held in the test. Optional integer `budget` limits interval evaluations after the fixed grid. An optional `rank` applies the selected result. The CLI includes every interval on [−180°,180°] per family. The panel lists open and interior intervals. Widths sum across both families, 720° before any pruning. A valid point in an open interval does not settle the rest.

| Case at ¼° spacing | Budget | Checked | Fits | Open degrees | Median ms |
|---|---:|---:|---:|---:|---:|
| Narrow | 128 | 128 | 0 | 140 | 7.1 |
| Narrow | 8192 | 394 | 19 | 0.00671 | 12.6 |
| Rolled | 128 | 128 | 102 | 155 | 10.4 |
| Rolled | 8192 | 618 | 197 | 0.01160 | 8.3 |

Medians of 11 local in-process calls each, including the grid. Timings vary with warmup. The small budgets return budget_exhausted. The larger budgets leave unresolved boundaries. The narrow 45° family has a numerical interior from 13.09387° to 13.15125°. The returned examples are representative placements, not a count of all continuous solutions.

For displacement P from the trap center at outlet height, trap heading unit vector i and outlet direction u, let d = i·u. The middle distance is |P·(i×u)| divided by √((1−d)(d−cos(2a))). Bound each sinusoid using its value and derivative at the interval center plus a second-derivative remainder. Project P in the two-axis basis, accounting for the fixed trap face offset. Intersect the resulting length bounds with the allowed link, connector and outlet exposures. Subdivide uncertain intervals in breadth-first order down to 0.001°, keeping unexamined intervals open. Exact parallel and full-turn candidates are tested separately. Floating-point padding and 1e−7 in slack are numerical safeguards. These are numerical bounds, with no formal proof of global coverage.

## Choosing an exact heading

**Add trap → Try a fit missed by ¼° steps**. Enter **13.125** and press **Try** to reproduce a fit with only 0.010″ exposed. Choose **Search between samples** and try the slider within the recovered interval. Entering 13.25° here misses both pairs. **Cancel** leaves the accepted assembly intact.

![Selecting a heading on a tight interval](reach/manual.png)

**Add trap → Try rolled → Explore trap rotation → ¼° → Search between samples → Improve shortest piece**. The shortest exposure improves from 1.8814″ to 1.9127″ over 173 additional trials at the same world end. The selected trap heading is −0.884284°, the two 22.5° bends roll 57.623926° and 93.097949°, and the cuts are 3.412728″, 12.232237″ and 2.662728″ in flow order. **Apply** commits a preview. **Save** keeps that pose locally.

![Improving the shortest exposed length](reach/improved.png)

Run `npm run --silent reach -- examples/improve.json`. Add `"rank": 1` to the improve command to apply the top result. The local search samples each numerical interior and halves its step around the best trial with a shared 2,048-evaluation cap. It keeps any better prior result. Unresolved spans remain open. The best tested minimum describes the model only. It gives no guarantee of a global optimum, collision clearance or a practical field cut.

## Remembering the same outlet

**Add trap → Try rolled → Remember target → Cancel**. Change the trap to 90°, pin it, reload and press **Compare saved**. Both bend pairs miss with that heading locked. Cancel keeps the accepted assembly. Unpin the trap and choose **Compare saved → Explore trap rotation** to find other headings. The remembered end holds the full world coordinates and axis independently of any pipe locks.

![Comparing the remembered end with an installed trap](reach/remember.png)

With no active target, **Remember current end** captures the accepted outlet. **Replace** and **Clear** update that single bookmark. Bookmark changes automatically save the accepted pose and locks locally. A preview stays a preview until applied. **Export** and **Open** carry the same optional bookmark in version 4 files.

Run `npm run --silent reach -- examples/remember.json` to remember a target, change the trap angle and recover a fit. Omit the target on a `remember` command to store the current end. Use `"target":"saved"` with solve or comparison commands and `{"type":"forget"}` to remove the bookmark.

## Accepted cut list

After applying [the improved rolled fit](#choosing-an-exact-heading), mark the connector installed and pin the outlet pipe. **Accepted cut list → Download cut list** shows 18.3077″ of total pipe. The connector consumes 12.2322″ and is already installed. Both the trap link and pinned outlet still count toward 6.0755″ remaining. The entire list follows the accepted assembly during a comparison. Apply the alternative to update it.

![Accepted lengths and locks after reload](reach/cuts.png)

Run `npm run --silent reach -- examples/cuts.json` for unrounded rows in flow order. The last command is `{"type":"cuts"}`. A pipe locked indirectly by a later part stays in the remaining total until explicitly marked installed. Full insertion is assumed. Check actual parts, accessibility, fit and field dimensions before cutting. Stock totals omit waste and kerf.

## Reaching a point after the first elbow

Start with the 45° pair and first roll 15° without a trap. Pin or mark the first elbow installed. **Reach a point · direction free → Preview point** uses (7, 4, −13) in by default. The first bend stays put, the connector cut is 7.18684″ and the outlet cut is 2.64039″. The second roll is 44.49783°. The resulting outlet direction is approximately (0.010206, 0.515816, −0.856639). Check that this direction is usable before applying.

![Preview with a known first elbow](reach/point.png)

**Use saved XYZ** ignores the remembered direction for this trial only. **Compare saved** still requires the original direction. The remembered point and axis survive Apply unless explicitly replaced. For the command equivalent use `npm run --silent reach -- examples/land.json`, with optional `"point":"saved"` or `"apply":true`.

Let h run from the first elbow center to the point, v denote the unit connector axis, F the face leg and a the bend angle. Resolve h along and perpendicular to v. The last center-to-end length L is the perpendicular magnitude divided by sin(a). The exposed tail equals L − F. The connector exposure equals h·v − L cos(a) − 2F. The perpendicular component fixes the last roll because L is positive. This mode requires ¼–36″ exposed at the outlet and 0–12″ between hubs. It replays the recovered direction and point under the actual locks. A miss concerns this one first elbow and these limits only.

## Reaching a line after the first elbow

With the default 45° pair and 15° first roll, choose **Reach along a line · direction free → Find stretches**. The 20″ line runs from A (7, −8, −10) to B (7, 12, −10). Violet marks the usable portions. Choose a bar or use the list to switch stretches. The slider stays inside one stretch. Each preview reports the resulting axis.

| Distance from A | Limiting exposures |
| --- | --- |
| 4.707786–8.180359″ | Connector reaches 0″ at the start and outlet reaches ¼″ at the end |
| 11.705645–17.577853″ | Outlet reaches ¼″ at the start and connector reaches 0″ at the end |

![Two reachable stretches at the same first roll](reach/segment.png)

Enter **6** in the first stretch, **Apply fit**, pin the connector and try the same line again. Two contacts remain at 6″ and 15.696001″. The fixed connector prevents sliding. The second elbow can still rotate.

![Connector pinned, leaving two contacts](reach/contacts.png)

Run `npm run --silent reach -- examples/segment.json`. Add a numeric `station` to the segment command for a single replay, and optionally `"apply":true` to keep the pose.

For station x along AB, axial distance is linear and squared perpendicular distance is quadratic. Solve for crossings of the exposure limits in the point calculation. Test the resulting partitions and their boundaries separately. This retains isolated contacts and rejects extraneous roots introduced by squaring. A fixed last bend reduces the calculation to intersecting the outlet ray with AB. Near tangencies and unstable intervals can return **unresolved**. Use unrounded positions for replay. Coordinates and lengths use floating-point inches. Line length must exceed 10⁻⁸″ and be at most 1,000″. The map models geometric reach at a free outlet angle. It does not evaluate obstacles, code or permission to drill.

## First roll ranges for one point

Start with the 45° pair and no trap. In **Reach a point · direction free**, change X to −7 and keep Y = 4 and Z = −13. **Preview point** misses at the default 15° roll. **Explore first roll** finds a range that wraps from 103.145465° through 180° to −162.635227°. Choose the positive portion and enter **120**. The second roll is 56.614535°, the cuts are 4.660805″ and 5.380087″, and the resulting axis is approximately (−0.623756, −0.100473, −0.775134). Apply and pin the first elbow. Repeating the same calculation now returns only 120°.

![First roll alternatives reaching one fixed point](reach/rolls.png)

Run `npm run --silent reach -- examples/rolls.json` to return ranges. Add `"roll":120` for that trial and optionally `"apply":true` to keep the pose. The point can also be `"saved"` to use the remembered XYZ alone.

The first bend center and inlet remain fixed. Let R be the distance from this center to the point, θ the angle of that vector to the connector, a the bend angle, and F the face leg. The connector exposure is R sin(a−θ)/sin(a) − 2F. The exposed outlet length is R sin(θ)/sin(a) − F. On the permitted triangle these vary monotonically in opposite directions. Intersect their bounds and invert the cosine projection of the target onto the rolling connector. Check the resulting boundaries and interiors by replay. Ranges use floating-point degrees and split at ±180°. They refer only to the chosen inlet and bend family. They do not certify joint clearances or grade.

## Pinning part of a suggestion

[Explore the roll at 120°](#first-roll-ranges-for-one-point). Expand **Apply fit and pin a part**, choose **First elbow**, then **Apply & pin**. This adopts and saves the whole preview. Only the chosen part receives a new pin. It holds the connected pieces upstream and leaves the rest editable. Existing installations and the remembered target stay unchanged. For pipe that is already glued, use **Installed** separately.

![Pin a bend from a proposed fit](reach/pin-fit.png)

**Compare from pin** reopens the accepted end under the current locks. Cancel that comparison and change Y from 4 to 5 under **Reach a point**. **Preview point → Apply fit** keeps the first roll exactly 120°. The second roll changes from 56.615° to 59.903° and the connector cut from 4.661″ to 6.021″. **Save** and reload to continue.

Run `npm run --silent reach -- examples/pin-fit.json`. Add a `pin` part identifier to a selected comparison, heading rank or applied point, segment or roll. Only adjustable parts present in that fit are eligible. An invalid request fails before the new session is returned.

## Straight-pipe fall and grade

Try the [improved rolled fit](#choosing-an-exact-heading). Click **Trap link level · Outlet pipe rising** in the viewport to see the proposed straight pieces. The 3.4127″ trap link is horizontal in this rigid trap model. The connector falls 2.5066″ over 11.9727″ horizontal run. The outlet **rises 0.3280″** over 2.6425″ horizontal run. The second piece drops farther than the last piece rises, so looking only at the combined change in height hides the reversal. This is a geometric demonstration with no drainage sign-off.

![Grade of each straight piece during a rolled preview](reach/grades.png)

For a unit flow direction u and nominal cut length C, fall = −C u_z and run = C hypot(u_x,u_y). A positive grade means downward travel, measured as 12 × fall / run in inches per horizontal foot. A vertical pipe has no finite grade and stores null. Components below 10⁻¹² in magnitude are treated as zero. Each straight includes insertion into the adjoining hub or hubs. The calculation excludes fitting curves and the internal water seal.

**Accepted cut list** and its text download stay on the accepted pose during preview. **Apply fit** updates them. Run `npm run --silent reach -- examples/cuts.json` to get the directions, fall, run and grade without display rounding.

## Minimum fall on a target line

Use two 45° bends with no inlet pipe or trap. Set **First roll** to 0°. Under **Reach along a line**, click **Load grade example → Find stretches**. This fills the target and minimum fields without moving any accepted parts. The 6″ line runs from (10, −3, −7.25) to (10, 3, −7.25). All six inches are geometrically reachable. The outlet is level at the center. Requesting 0.25 in/ft on both downstream straights keeps stations 0–1.946278″ and 4.053722–6″. The middle 2.107443″ falls short. At station 1.5″ the outlet drops 0.4769 in/ft.

![Geometric and filtered reaches](reach/grade-line.png)

Clear **Min. fall** to remove the filter. Zero allows level pipe but excludes a rise. This field concerns only the connector and outlet during this line comparison. It is a user-selected geometric constraint. It does not set a job rule or evaluate upstream pieces, fitting profiles, the trap or code.

Run `npm run --silent reach -- examples/fall.json`. Optional `minimumFall` is in inches per horizontal foot. At a requested station the limit applies again before adoption. For a unit flow direction u, the threshold is u_z ≤ −g / hypot(12, g). On a line the outlet direction equals cos(a) v + sin(a) w / |w|, where v is the connector direction and w is the perpendicular residual. Intersect that expression with the threshold by squaring, then test the original signed condition. Near numerical tangency, coverage may remain unresolved.

## Pick a part in 3D

**Try rolled → Pick part**. Click the short connector between the two black elbows. It highlights in violet and the sidebar shows its nominal cut (2.250″), exposure (0.750″) and two insertions. Nothing changes until **Apply & pin**. That action saves the whole proposal and explicitly pins the connector. Both the first elbow and inlet are now held by the connector. The second elbow and outlet can still change.

![Selecting the proposed connector](reach/pick.png)

Click **Done** to return to map selection. With **Add trap** on an unlocked assembly, the U-shaped body and its short link are separate pick targets. A click on the accepted trap offers **Pin**. This keeps the current geometry. Only the separate **Installed** action records a glued joint.

![Picking the accepted trap](reach/pick-trap.png)

Drag to orbit. Only the current solid assembly participates in picking. The ghost, grid, target and map dots are excluded. For hidden or flush pieces use the part list in **Keep in place** or **Apply fit and pin a part** in the preview. The displayed bodies are schematic.

## Using a loose connector

Start with the 45° pair without an inlet pipe or trap. Under **Reach a point**, leave (7, 4, −13) in place, enter **5** for **Connector cut** and click **Explore first roll**. The cut includes ¾″ in each hub, leaving 3½″ exposed. Choose either contact in the list.

| First roll | Second roll | Outlet direction |
| ---: | ---: | --- |
| 1.397558° | 55.979° | (0.206, 0.591, −0.780) |
| 58.092205° | −55.979° | (0.614, −0.123, −0.780) |

![Two placements using the same loose connector](reach/loose.png)

Both reach the same point, with a 5.032″ outlet cut. **Apply fit** leaves the connector free to move. **Apply & pin** holds its position if you choose the connector. A blank length restores the roll ranges. The trial length applies only to **Explore first roll** and **Explore saved XYZ**. The model allows connector cuts from 1.5″ to 8.401754″ at this target. The lower limit means touching hub faces. Measure actual components and assembly access.

Run `npm run --silent reach -- examples/loose.json`. Pass the full precision first roll from a returned contact as `roll` to replay. For cut C and socket depth H, the distance between bend centers is D = C + 2(F − H). Let R be the distance from the first center to the target. The positive final leg length is L = √(R² − D² sin² a) − D cos a. The required projection along the connector is D + L cos a. Invert the same cosine as for the first roll ranges. The two possible signs give different outlet directions unless the solutions coincide.

## Turning the trap with a known cut

Choose **Add trap → Reach a point → Load 5″ example**. The 45° pair has a 2.500″ trap link cut and a 5.000″ connector cut. Target (7, 18, −8) is missed at the initial 0° trap heading. **Explore trap turns** finds a numerical heading range from 36.040334° to 101.458655°. Enter **65** and switch the roll pair. Both options have the same 4.673925″ outlet cut, but different directions.

| Option | First roll | Second roll | Outlet unit direction |
| --- | ---: | ---: | --- |
| [1](reach/loose-trap-a.png) | −18.975154° | 91.219498° | (−0.2486, 0.6559, −0.7128) |
| [2](reach/loose-trap-b.png) | 33.736668° | −91.219498° | (0.4826, 0.3149, −0.8173) |

![Second fit at 65 degrees](reach/loose-trap-b.png)

Pin just the trap at 65°. Both choices remain at that one heading. Pinning the first elbow as well retains only the selected roll. The nominal trap outlet is level. This study checks geometric reach with free outlet direction.

Run `npm run --silent reach -- examples/trap-cut.json`. Add `"heading":65` to list the two choices and optionally `"rank":2` to apply the second. The numeric calculation holds the link length constant and uses one rigid trap. Let K be the horizontal distance to the first bend center, B the squared target distance from the trap axis at outlet elevation, x the projection of the target onto the trap heading, D the center spacing, a the bend angle, and L the final center-to-end distance. Then 2Kx = B + K² − D² − L² − 2DL cos a. Compatibility requires (D + L cos a − (x−K) cos a)² ≤ (B − x²) sin² a.

Substitution gives a quartic in L. The solver partitions at derivative roots, bisects sign changes, maps boundaries back to headings and replays the cut at boundaries and between them. The coverage is numerical. Near-coincident roots and extreme coordinates are subject to floating-point tolerances. A near-axis case or failed boundary replay can remain unresolved. No claim of general impossibility follows from an empty result.

## Opening a separate trap demo

In the regular lab, choose **Try trap demo** to open **/?demo=trap** in a separate tab. It starts at the [65° example](#turning-the-trap-with-a-known-cut). Switch **Roll pair** and watch the last leg change direction. Slide the trap heading. To keep a piece, choose **Pick part**, click the visible connector and choose **Apply & pin**. Install only with the separate **Installed** control.

![Demo with two available axes](reach/demo.png)

The regular job stays in its original tab and local storage. The demo uses separate tab storage for Save, automatic lock saves and reopening files. Reload restores the last saved demo assembly. Unsaved previews are temporary. **Export** downloads the accepted demo assembly as reach-demo.json. Export before closing the tab if you need it later. Use **Return to lab** for the locally saved job, or switch back to the original tab to continue an unsaved edit. [Phone layout](reach/demo-phone.png).

## Seeing both paths together

Open **/?demo=trap** in a fresh tab. At 65°, **Show both paths** draws the selected roll pair solid and the other one violet. Switch the pair to change which path you can pick. Turn off the overlay for a single path. Use **Front → Pick part**, select the solid second elbow, then **Apply & pin**. Reopen **Reach a point → Explore trap turns**. The lock leaves one pair. Regular comparisons still have their separate **Previous** control.

![Two roll pairs at the same point with a five-inch cut](reach/both-paths.png)

The second elbow centers are 5.0226734″ apart. The outlet directions differ by 48.0035597°. Both runs use a 2.500″ trap link, 5.000″ connector and 4.673925″ outlet cut. Their shortest exposure is the same 1.000″ on the link. A change of roll moves the center around a circle with radius 8 sin(45°), giving the center displacement from the chord between rolls. The same chord follows from the outlet angle and the 6.173925″ distance back to each center. This displacement compares two possible placements. It does not measure obstruction clearance. A common point alone will not align two pipes.

## Matching a pipe with a known cut

Add the trap with 1″ of link exposed. Keep the two 45° bends. Open **Fit a cut to a fixed pipe end → Load twin example → Find matching headings**. Use **Top**, switch between −12° and +12°, then apply and pin the trap at +12°. Run the same alignment again. Only +12° remains. With your own data, enter the coordinates in inches and an outgoing axis, or choose **Use saved end**. The demo also offers **Solve again using this outlet axis**. It sends the point, direction and cut back to the solver without passing the preview heading.

![A fixed point and axis at the selected positive heading](reach/aligned-cut.png)

Replay with `npm run reach -- examples/align-cut.json`. Both paths use cuts of 2.5″, 5″ and 5.5″, with 1″ minimum exposure. Both residuals are below 1e-12 inches and degrees on this example. Add `"rank": 2, "pin": "trap"` to the last command to adopt the positive heading. The command also takes `"target": "saved"`.

Let K be the radius to the first elbow center about the trap axis at the rise datum. D is the distance between elbow centers (8″ here), a is the bend angle. The second center is at a fixed radius whose square is K² + D² + 2KD cos(a). Intersect the reverse ray from the pipe end with this sphere. Only the nearer intersection can extend outward along the specified axis because the two bends turn at most 90°. Projecting that center onto the horizontal trap heading must give K + D cos(a). That gives at most two headings. Check each against both turns, socket lengths and locks, then replay it. No heading grid is used.

This assumes a rigid level trap, one fixed link length, equal-angle bends, a 1.5–13.5″ connector cut and ¼–36″ of exposed outlet. Replay requires a point error at most 1e-7″ and direction error at most 1e-6°. Enter unrounded values. A miss is limited to this numerical construction and its bounds. Access, clearance and proper drainage still need checking.

## Finding the connector length

In a fresh **Try trap demo** tab keep the first roll pair at 65°. Select **Solve again using this outlet axis → Cancel**. Change the connector to 5.01″. **Find matching headings** finds no match. **Find other cut lengths** treats the entered number as a stock comparison only. Switch between the results. Positive means material left over before kerf. Negative means the piece is short. Blank stock requests a new cut.

| Trap heading | Connector cut | Outlet cut | Stock remaining | Minimum exposure |
| --- | ---: | ---: | ---: | ---: |
| 65° | 5.000000″ | 4.673925″ | +0.010000″ | 1.000000″ |
| 31.922872° | 1.500572″ | 10.893823″ | +3.509428″ | 0.000572″ |

![The second choice brings the hubs nearly into contact](reach/other-cuts.png)

The first fit preserves more working space. Both reach the same point and axis with a 2.5″ link cut. The second leaves less than a thousandth of an inch between hubs. That is a nominal geometric fit, with no allowance for part variation. Pinning a connector freezes the upstream joints. Retrying then tests only the held heading. A comparison does not cut or install anything.

`npm run reach -- examples/find-cut.json` lists both. Use `"target": "saved"` for a remembered end. Omit `stock` for new pipe. Specify a one-based `rank` and optional `pin` to apply. Choices are ordered by their shortest exposure, largest first, without assuming available stock is binding.

For a horizontal trap heading h, subtract the first elbow center from the target. Project the result perpendicular to outgoing unit axis u, giving W. If the center distance is D and bend angle is a, then |W| = D sin(a) and W·h = D cos(a)(1 − h·u). Eliminate D, square and isolate roots over two bounded half-angle charts. Reconstruct and replay each candidate to remove spurious signs. The solver uses the same cut limits and replay tolerances as fixed-cut alignment. Numerical roots can coalesce. The reported set is a comparison of recovered placements, with unresolved coverage.

## Keeping the entire connector

Try the same 5.01″ example as above. This time choose **Vary trap link**. The solver keeps the full connector, changes the trap heading to 65.032256°, and uses a link cut of 2.495817″ and outlet cut of 4.665906″. The first and second rolls are −19.005343° and +91.187082°. The link is shorter by 0.004183″. These differences are nominal and may be smaller than practical measuring accuracy. A held link blocks this change. An installed connector holds all upstream geometry as well.

Run `npm run reach -- examples/fit-stock.json` to reproduce. For a sliding example use a 5″ cut and target `[24.50060424949238, 0, -3.9068542494923806, 1, 0, 0]`. The 0° heading permits a continuous 0.25–6.75″ of exposed trap link. Use `"rank": 1, "station": 2, "pin": "lead"` to take the 2″ station and pin the link. That gives cuts of 3.5″, 5″ and 5.75″. **Balance** returns to 3.5″ of exposed link before pinning.

![Selecting the two-inch station while keeping a five-inch connector](reach/stock-slide.png)

With q measured from the trap rise datum, trap heading h, outlet direction u, elbow spacing D and bend angle a, put d = h·u. Both unknown outer lengths vanish on projection onto h×u. The remaining equation is (h·(u×q))² = D² (1−d)(d−cos(2a)). Solve in two bounded half-angle charts, project back for the outer cuts and replay. Parallel ends allow a slide. Near-parallel numerical coverage is unresolved. The free outer pieces each require ¼–36″ exposed in this trial. Only geometric alignment is checked.

## Tape marks and outlet shift

Open **Tape marks and outlet shift** on a preview or the accepted assembly. Pick ⅛, 1/16, 1/32 or 1/64″. A held or installed prefix stays exact. Check **Keep connector length exact** if that piece is already cut but still loose. Only this calculation holds it. No lengths or joint states are changed by the comparison.

For the 5.01″ example, keep the connector exact and choose 1/16″. The nominal outer cuts of 2.495817″ and 4.665906″ round to 2.500000″ and 4.687500″. With fixed rolls and socket insertion, the outlet shifts by (−0.003603, +0.017955, −0.015392)″, or 0.023922″ total. This shift is relative to the nominal pose. Its axis stays unchanged.

![Measuring a rounded pair of outer cuts](reach/tape.png)

Run `npm run reach -- examples/tape.json` for a case where the two end pipes are parallel. Rounding each independently moves the outlet 0.055″. Taking the outlet down one mark instead gives 0.0075″. The comparison considers only the marks immediately above and below each free length, up to eight combinations, and prefers more exposed pipe on a distance tie. The length checks exclude missing outer pieces and negative connector gaps. Contact and exposures below ⅛″ are flagged separately. These are geometric comparisons, with no implied field tolerance.

To measure the pre-cut piece via CLI, add `"rank": 1` to the fitStock command in examples/fit-stock.json and append `{"type":"tape","division":16,"holdConnector":true}` to the commands.

## Roll allowance at a dry joint

Open **Roll allowance** on the first pair in a fresh trap demo, or run `npm run reach -- examples/roll-room.json`. The example limits are 0.0625″ of displacement and 1° of directional error relative to the displayed placement. They are editable diagnostic inputs. The model assumes all other rolls and cuts stay exact.

| Dry joint | Nominal | Allowed change | Outlet shift for a 1° change |
| --- | ---: | ---: | ---: |
| Trap | 65° | ±0.18542° | 0.33707″ |
| First elbow | −18.97515° | ±0.36424° | 0.17159″ |
| Second elbow | 91.21950° | ±0.82028° | 0.07619″ |

![Single-joint allowances for the first roll pair](reach/roll-room.png)

The position limit binds all three. Changing the examples to 3″ and 0.1° makes direction the binding limit. Pin the connector and only the second roll is adjustable. A held joint lists its holder. The panel follows the preview and returns to the accepted pose on cancellation.

For distance R from the outlet point to the joint axis, a rotation by θ displaces the endpoint by 2R sin(|θ|/2) up to a half-turn. Use the same formula for the outgoing unit vector's distance from a parallel axis through the origin, converting allowed tilt β to chord 2 sin(β/2). Take the smaller of the two half-ranges. Full turn means all angular positions satisfy both limits. The allowances cannot be added together. There is no tolerance for collision, socket variation or field assembly implied here.

## Aiming a remaining dry joint

In a fresh trap demo with the first pair selected, choose **Remember target**. Expand **Apply fit and pin a part**, choose **Connector** and apply the pin. Set the second roll to 0°. Open **Roll allowance → Aim at remembered end**. The target ring marks the remembered end. The solid assembly is still accepted and the blue trial shows the single change. With 1/16″ and 1° limits the second roll can be 90.399222° through 92.039774°. **Apply this angle** returns it to 91.219498° to display precision. The target and connector lock remain. Save to retain the resulting angle.

![Returning to the remembered outlet by turning the remaining free joint](reach/aim.png)

Run `npm run reach -- examples/aim.json` for a no-trap case. A connector pin leaves one window of 71.314709° through 72.935291°. Add `"rank": 1` to the last command for the closest point in that window, or include `"angle": 72` to choose a different allowed position. Out-of-window requests are rejected. Set both limits to zero to request coincidence within floating-point precision.

For each free rotation, downstream XYZ and the unit direction travel on two circles. Three cardinal poses determine each circle's center and basis. If R is the circle radius and r the projected distance of the target from its center, the squared miss above the minimum is 4Rr sin²(Δ/2), where Δ is measured from the closest angle. Use the resulting arcs for position and direction together. An arc crossing ±180° is split for selection. The tool reports actual residuals relative to the remembered end. A miss says only that a single free joint could not satisfy both limits with the other angles and cuts held.

## Trying an angle inside a window

While aiming at the remembered trap-demo end with the connector held, move the slider, type an angle or choose **Try 91°**. For the first demo pair, 91° moves the outlet 0.016724″ and tilts its axis 0.155208° relative to the target. This approximation meets the example limits. **Closest point** returns to 91.219498° before applying. Type 80° and the apply action disappears. Reducing the point limit to 0.0001″ removes the whole-degree option. The exact result remains available.

![Trying 91 degrees without moving the installed connector](reach/aim-mark.png)

Use `npm run reach -- examples/aim-mark.json` to apply 91° to the equivalent pinned job. The shortcut uses the closest whole degree to the suggested angle *inside this interval*. It does not round other angles. Changing limits or choosing another interval restores the closest point. The solid pose stays unchanged until **Apply this angle**.

## Mapping both rolls with fixed cuts

In a fresh **/?demo=trap**, choose **Remember target**. Under **Apply fit and pin a part**, pick the trap and apply. Set both rolls to 0°. Open **Roll allowance** and aim at the remembered end. Neither joint alone can recover it. Choose **Map both rolls**.

![Exact pair and second-roll windows in the trap demo](reach/pair-map.png)

Each teal line shows the full second-roll range at one first roll. Tap a column or type −19° as the first roll, then try a second angle and inspect the blue trial. The orange point restores the original fit. The first roll is sampled, so blank space between columns remains unresolved. With both limits at zero and a 15° step, all 24 grid rows miss. **Exact pair** recovers −18.975154° and 91.219498° from the target pose. **Apply both rolls** changes only the free rotations. The 5″ connector, pinned trap and other cuts stay put.

Run `npm run reach -- examples/pair-map.json`. Add `"rank": 1` to the last command to apply the first interval of the recommended row. For another trial set `"roll": -19, "position": 0.0625, "direction": 1` instead of the zero limits. Set `"angle"` with a rank to try a particular second roll within that interval. A pin on the first bend or connector fixes the first roll. An installed part stays fixed throughout.

## Checking between rows

Try the [two-roll example](#mapping-both-rolls-with-fixed-cuts) again. After pinning the trap, before zeroing either roll, choose **Use current** under **Outlet target**. Edit Z to −7.96″, then **Remember target**. Set both rolls to 0°, aim and map as above. Use a 15° first-roll step, 0.045″ outlet shift and 0.4° direction change. The chart has no fitting rows. Choose **Check between rows**.

![Checking an approximate target between grid rows](reach/bound-rolls.png)

Tap the strip or type a first angle. Teal means that at least one second roll works for each first roll in that range. The required second roll can vary. Gray is excluded by the numerical bounds. Amber remains unresolved. The strip zooms to the surviving range. Totals cover the whole turn. The suggested −18.984375° and 90.864292° give 0.029804″ position error and 0.246537° axis error. Apply only after inspecting the trial.

Run `npm run reach -- examples/bound-rolls.json`. Each covered band includes one second angle that works throughout that band. To replay the candidate, change the last command type to `pairMap`, supply its first angle as `roll` and set `rank` to 1. On this example the candidate has just one second-roll window.

For a half-width h, every downstream point moves at most 2R sin(h/2) from its midpoint pose. R bounds the distance from the first joint axis using the inter-center length times sin(bend angle) plus the remaining length times sin(twice that angle). Direction moves at most h. A missing overlap even with those margins added excludes the band. A working angle with the margins subtracted covers it. Marginal bands split until `resolution` (default 0.001°) or `budget` (1,024 midpoint checks). All leftover widths stay unresolved. A recovered point may exist even if the covered width is zero. These are geometry checks only.

## Choosing both angle marks

Open **/?demo=trap** in a fresh tab and apply the fit with the trap pinned. Set the two rolls to −19.49° and 30.51°. Choose **Use current** and **Remember target**. Zero both rolls. Under **Roll allowance**, aim at the remembered end and choose **Map both rolls**. Keep 1/16″ and 1° as the limits.

Set **Elbow marks** to 1°. Rounding both angles individually gives −19° and 31°, missing by 0.0854″. Two other pairs work. Select one and press **Try these marks** to see a trial. Use **Apply both rolls** to commit.

| First | Second | Point miss | Axis miss |
| ---: | ---: | ---: | ---: |
| −19° | 30° | 0.03996″ | 0.43093° |
| −20° | 31° | 0.04226″ | 0.42449° |

![Selecting two working whole-degree angles](reach/marks.png)

Each pair is ranked by whichever miss takes up the bigger fraction of its limit. Lower is better. The list shows up to six, counting ±180° once. A pinned first roll stays at its actual angle. A blank result for 5° marks leaves finer angles available.

Run `npm run reach -- examples/marks.json` and add `"rank": 2` to the final command to replay the second choice. The rank in each output row identifies its conditional second-roll interval for `pairMap`. The input rank for `marks` selects from the sorted pair list.

## Checking simultaneous setting error

Use the [whole-degree example](#choosing-both-angle-marks), and try −19° and 30°. Before applying, expand **Setting error on both elbows**. Each ± value is the most that joint may drift from its trial mark, in either direction. The trap and cuts stay fixed. A pinned or installed prefix has zero adjustment.

![Checking simultaneous errors on the two dry elbows](reach/setting.png)

At ±0.1° on each, the modeled end stays within 0.050402″ and 0.516142° of the remembered target. Increase the second to ±1° to see a pair that misses. The controls leave the trial intact. Reproduce with `npm run reach -- examples/setting.json`. In the last command, `first` and `second` are half-widths in degrees.

The check bounds the distance of both the outlet point and the unit direction vector from their targets. For fixed roll on either elbow, changing the other traces a circle. Linear interpolation across a half-width h in radians has error at most R h² / 2 for a radius bounded by R. Interpolate in both variables and add the two errors to the largest corner miss. Split ambiguous boxes. A failing pair is replayable. Any boxes left at the budget or numerical cutoff keep the result unresolved. The check covers geometric setting error only, with nominal part dimensions.

## Choosing cuts and rolls together

Try the [whole-degree example](#choosing-both-angle-marks). Choose **Cuts + rolls** while aiming, with 1/16″ tape and 1° elbow marks. The 4.673925″ nominal outlet cut lies between 4⅝″ and 4 11/16″. The longer cut puts −20° and 31° first with a 0.038434″ position miss and 0.424489° angle miss. That changes the order from the unrounded example. The shorter cut also works with −19° and 30°.

![Checking a proposed cut set and rolls against the remembered end](reach/marked-cuts.png)

The list shows the best pair for each usable combination of adjacent cuts. Use **Keep connector cut exact** if it is already cut but can still rotate. A pin or installed lock fixes its upstream geometry too. Inspect the blue trial, the table and the setting error check. **Apply cuts and rolls** adopts the selected lengths and angles. Save to retain them. Check slope and access separately.

Run `npm run reach -- examples/marked-cuts.json`. Set `"rank": 1` in the last command to adopt the first cut set. Set `"holdConnector": true` to keep its length or change `division` to 8, 16, 32 or 64. The search considers only the adjacent marks on existing free pieces. A miss leaves other cuts and angles open.

## Including saw error

With the [first marked plan](#choosing-cuts-and-rolls-together) selected, leave **Keep connector cut exact** off and open **Saw and elbow setting error**. Enter 0.012″ for each free cut and ±0.1° for both rolls. The allowed point miss is 1/16″, or 0.0625″.

![Saw and roll errors that together exceed the limit](reach/saw.png)

Either the cut errors alone or the roll errors alone stay within the limits. Together they can miss by 0.063517″. The failing combination uses 2.512″ for the trap link, 5.012″ for the connector, 4.6995″ for the outlet pipe and rolls of −20.1° and 30.9°. These are example errors, with full insertion assumed. They do not describe a manufacturer's tolerances.

Run `npm run reach -- examples/saw.json`. The `saw` command checks the current trial against its target. It omits held lengths, including the connector if `holdConnector` is true on this command. For fixed rolls the outlet is affine in the cut lengths. Its distance to the target is convex, so at least one extreme combination attains the worst distance. The direction is independent of length. Each extreme combination gets its own angular check budget. Any inconclusive checks leave coverage unresolved unless a definite miss is found.

## Cut and roll demo

Open **/?demo=marks** from **Try cuts and rolls together**. The initial blue trial uses the first [marked cut set](#choosing-cuts-and-rolls-together). The solid assembly keeps its pinned trap at 65°. The remembered destination comes from the original unrounded geometry. The limit is 1/16″ and 1°.

![Marked cuts demo with the combined miss](reach/marks-demo.png)

1. Choose **Saw only**. Each of the three free lengths can move independently by ±0.012″.
2. Choose **Rolls only**. Hold the lengths exact and allow ±0.1° at each dry elbow.
3. Choose **Together**. Both single checks work. The combined box includes a 0.063517″ miss. Compare the next cut set or change the tolerances to see the effect.

The controls change the error assumptions. The proposed assembly remains a trial until **Apply cuts and rolls**. **Save** stores the accepted assembly for this tab. Reload restores the saved pose and locks. Use a fresh tab from the lab for a fresh example. The trap demo and regular job have their own storage. Reproduce the initial combined check with `npm run reach -- examples/saw.json`.

## Finding the cut allowance

Open **/?demo=marks** and choose **Together**. Under **Saw and elbow setting error**, choose **Find cut allowance**. It uses the displayed lengths, remembered end, outlet limits and both angle errors. Each free cut can err in either direction independently.

![The covered cut allowance and a failing upper example](reach/saw-range.png)

The first plan with ±0.1° roll error stays within the model limits through ±0.011413″ on all three free cuts. At ±0.011475″ a miss is possible. **Try** inserts the covered endpoint rounded down, leaving the accepted job unchanged. Change the choice or hold the connector and repeat. The second cut set has a smaller allowance, about 0.0039″.

Run `npm run reach -- examples/saw-range.json`. The `sawRange` command bisects nested error boxes. A verified smaller box provides a lower bound and a specific failure provides an upper bound. The default search uses a ¼″ cap, 0.0001″ bracket width, at most 24 checks and up to 128 angular boxes per length vertex. Set `cap`, `checks` or `budget` to change these. An unresolved midpoint never establishes a failure. Reported precision describes the calculation. It does not establish field accuracy.

## Comparing more than one pair per cut set

In **/?demo=marks**, enable **Compare plans with errors**. The two adjacent outlet cuts give three nominal fits. Two fits use the same 4 11/16″ outlet piece. Select either one and switch between **Saw only**, **Rolls only** and **Together**. The trial retains that pair while it remains listed. The comparison allows application only for a covered plan. The regular view still lets you work with nominal geometry.

![Alternate roll pair selected for the same cut](reach/compare-errors.png)

A second case shows why the additional pair matters. Run `npm run reach -- examples/compare-errors.json`. Of six nominal fits, only the second tolerates every modeled cut error of ±0.01″ and roll error of ±0.1°. Both leading options use a 4⅝″ outlet cut. The first (−19°, 2°) misses under error. The second (−20°, 3°) bounds the errors by 0.046271″ and 0.672487°. Add `"rank": 2` to the last command to apply that choice.

The comparison considers up to six pairs per adjacent cut set and 16 plans total by default, sorted by nominal score. It uses 32 angular checks per length vertex. The command accepts `limit` up to 48 and `budget` up to 128. Untested pairs and unresolved checks remain separate. The detailed check on a selected plan has a larger budget, so it can sometimes resolve a range that the comparison left open.

## Reading the bend direction

Open **Elbow marks** in **/?demo=marks**. Choose **Rolls only**, apply, then select **2 · Second**. In **Pick part**, selecting either elbow also brings up its guide. The guide follows the solid assembly. During a blue trial it still reads the accepted solid. The cut list always describes the accepted assembly.

![Downstream dial and second elbow on the solid assembly](reach/clocking.png)

Look from the upstream end along the incoming pipe. Put the blue reference at twelve o’clock. Orange points toward the outgoing bend. For a vertical inlet the first reference is room +X. After the trap it is straight down. For elbow two, imagine turning it until the outlet is parallel to the original inlet and points the same way. That's zero. Transfer this plane to the connector before rotating. At 180° the two senses land at the same point.

The dial measures the projected bend, so its sign can differ from the model control. In the screenshot the second control reads +31° and the downstream instruction is **31° counterclockwise**. Run `npm run reach -- examples/clocking.json` for a different pair with 20° and 3° counterclockwise. The CLI includes the three-dimensional reference vectors. Precision on the dial describes geometry only.

## Measuring around a straight pipe

In **/?demo=marks**, use **Rolls only → Apply**, then **Elbow marks → Second → Measure around the pipe**. Enter the full circumference in inches. A blank uses π × 2.375″ for the modeled straight pipe. Each pipe has its own temporary measurement. These readings leave the assembly, saved job and nominal fitting dimensions unchanged.

![Downstream dial and wrap distance for elbow two](reach/wrap.png)

For a 7½″ wrap, each inch is 48°. The second elbow's 31° counterclockwise mark is 31/48″ from zero. The closest 1/32″ tick is 21/32″, which gives 31½° counterclockwise. Error is −0.5° because clockwise is positive. The two distances start from the same zero and end at the same line. The strip illustrates one revolution with zero in the middle. Use the numerical distances for layout.

Run `npm run reach -- examples/wrap.json` for both readings. No inlet pipe means no first wrap. Zero face gap means the mark will be hidden after seating. These are reference marks on straight pipe. Hub diameter, actual access and fit still need field verification.

## Trying both wrap marks together

Open **/?demo=marks → Rolls only → Apply**, then **Elbow marks → Second → Measure around the pipe**. Enter 7.5 for both circumferences, choose 1/32″ and **Compare tape marks**. Match **Current outlet** to measure the shift from the solid assembly. **Remembered end** uses the original destination instead.

![One of 57,600 pairs works](reach/wrap-pairs.png)

At 1/16″ position and 1° direction allowance, independently rounding both marks gives 13/32″ and 21/32″ counterclockwise. That misses by 0.08725″. Keep the first and move the second back one tick to ⅝″. The shift drops to 0.05568″ and direction error increases from 0.3665° to 0.7631°. Both now fit. Only one of 57,600 pairs passed. The blue trial is temporary until **Apply pair**. Close the panel or discard to leave the solid unchanged. Save retains the resulting angles. The temporary wrap measurements stay out of the job.

`npm run reach -- examples/wrap-pairs.json` reproduces this run. Positive distances are clockwise downstream. Add `"rank": 1` to apply the first result. The optional `"target": "saved"` requires a remembered outlet. Each joint uses signed tape ticks through the first tick at or past half a revolution. Equivalent marks count once. Pinned and installed parts retain their exact angles, as does a first elbow without a modeled inlet pipe. The trap and lengths stay fixed. The comparison tests up to 100,000 pairs and lists the six fits with the smallest worst fraction of the entered limits. A miss says nothing about positions between the ticks.

## Printing the accepted wraps

Open **Elbow marks → Measure around the pipe** and enter the measured circumference of each straight pipe. **Print accepted wraps** uses the solid accepted angles even during a trial. Apply a proposal first to print its new settings. **Save SVG** downloads a drawing with physical dimensions. Run `npm run --silent reach -- examples/wrap-sheet.json > wraps.svg` to generate a standalone example.

![Letter sheet for the two accepted marks with a calibration line](reach/wrap-sheet.png)

1. Select Letter landscape, 100% scale and no fit-to-page. Check that the line at top right measures exactly two inches and that each strip width matches the corresponding pipe circumference. Discard a scaled print.
2. Retain the arrow and part number when cutting the strip. Wrap it around the loose straight pipe with text out and the arrow pointing downstream. Bring both zero edges together on the reference line without stretching. Confirm the sense looking along the flow before using the bend line.
3. The strip shows the calculated angle. It does not round to nearby tape ticks. A fully seated piece may hide the mark. Verify the actual parts, access and insertion. Installed parts are listed for reference only.

The drawing omits the first strip without an inlet piece and rejects circumferences over 9½″. Its 10 × 7 inch SVG includes a scale check. Printer scaling and real fit remain unverified.

## Rolling the exit with a minimum fall

In the regular lab, use two 45° elbows and **Add trap**. Set the first and second rolls to 0°. Pin the connector. Open **Straight pipe grades** (or click **Trap link level** in the viewport) and choose **Find roll intervals**. With 0.25 in/ft requested, pick the positive interval and enter 45°. Blue shows the trial exit. **Apply turn** changes only the second elbow roll. The first elbow, trap, cuts and pins stay put.

![Grade interval trial at 45 degrees with a pinned connector](reach/fall-turns.png)

The connector drops 12 in/ft. The exit is level at zero. Its vertical direction is (cos t − 1)/2, so a minimum of 0.25 in/ft requires |t| ≥ 16.596029°. The two displayed ranges meet at ±180°, one physical orientation. At 45° the exit drops about 1.7765 in/ft. An exit without a tail is a direction, not a measured pipe run. The trap link upstream is still level. This comparison checks only the connector and exit axis.

In general the exit vertical component has the form C + A cos t + B sin t. Values at 0°, 90° and 180° determine the coefficients. The tool solves for directions at or below −g / hypot(12,g), where g is the requested fall. The full interval includes its boundaries. The slider samples it and the number field permits intermediate angles. Use the slider endpoints for exact boundaries. A downstream hold permits only the accepted turn.

Run `npm run reach -- examples/fall-turns.json` for the ranges. Add `"turn": 45` to the final command to apply a checked angle, with an optional `"pin": "last"`.

## Mapping two rolls by fall

With two 45° elbows, **Add trap**, set **First roll** to 135° and pin the trap only. Open the grade warning. The connector rises, so **Find roll intervals** cannot help at that first setting. Choose **Map both** with 0.25 in/ft. Click in teal or enter 23.456° for the first roll and −115.5° for the second. The accepted assembly stays solid until **Apply turn**. The chart shows 181 first rolls, or one when fixed. Choosing a point between samples recomputes the available second roll intervals and selects the nearest value within them.

![Recover a falling connector and exit with both rolls free](reach/fall-map.png)

Why the first range is continuous here. Let a be the elbow angle, r the first roll, and g the requested fall. For a horizontal trap exit the connector points down by sin(a) cos(r) per inch of pipe, which must be at least g / hypot(12,g). In the example this gives ±88.312029°. Any passing connector has a downward pitch between 0° and a. At the steepest second turn, the outlet pitch is that pitch plus a, at most 90° for these fittings. So a free second elbow always has some qualifying direction. With a vertical inlet the connector fall is independent of r and zero second roll points straight down. A downstream lock holds the first roll too, so only the actual locked directions count.

Run `npm run reach -- examples/fall-map.json`. The optional `roll` returns a continuous row. Add `"turn": -115.5` to apply the pair. A pin on the connector leaves just its first roll available. No pitch claim is made for the horizontal trap link.

## Pin and retarget demo

Open **/?demo=fall** or **Try pinning a falling pair** from the regular lab. The solid assembly starts with a pinned trap and a rising connector. Blue shows a trial where the two downstream directions meet 0.25 in/ft. The upstream trap link stays level.

![Pair of rolls before pinning](reach/fall-demo.png)

1. Click a teal point. Or enter 23.456° under **First roll** and −115.5° under **Trial roll**.
2. Click **Apply & pin first elbow**. This accepts both angles and saves the pin in this tab. The map narrows to one first roll. The remaining teal line shows where the second elbow can turn.
3. Try −45°, click **Apply turn**, then **Save**. Reload and check both angles. Use **Export** for a lasting copy. A new demo tab opened from the regular lab has separate storage. Regular, trap and marks jobs are untouched.

![Holding the first elbow while trying another second turn](reach/fall-pin.png)

Run `npm run --silent reach -- examples/fall-demo.json` for the same assembly and locks. Pinning the first elbow also holds its upstream parts. No installation is recorded.

## Combining fall with a remembered end

In the regular lab choose two 45° bends, add a trap, set both rolls to 0°, leave the outlet pipe absent and pin the connector. Choose **Remember end**. Open the grade warning and select **Also match remembered end**. Try **0.25 in/ft**, **0.5″** and **13°**, then **Find roll intervals**. The first elbow stays fixed. Pick the positive interval and enter 17.1°. Compare the blue exit with the target ring before applying.

![Two small windows satisfy both grade and endpoint limits](reach/fall-aim.png)

The level outlet at zero hits the target exactly and fails the requested fall. Position alone permits ±18.081262°. The minimum fall requires at least 16.596029° of second roll in either direction. A 17.1° trial gives 0.26531 in/ft, 0.47307″ and 12.06900° of miss. Tighten the position limit to 0.4″. Now the maximum turn is 14.443273°, so the two requirements no longer overlap. These conclusions apply at the fixed first roll and current cuts.

Run `npm run reach -- examples/fall-aim.json` to compare the geometry and combined intervals. Add `"turn": 17.1` to apply a checked choice. Position, direction and both fall checks run again on application. The horizontal trap link remains outside the filter.

## Sampling both rolls against the remembered end

In the regular lab, add a trap, set the heading to 65°, first roll 23.456° and second roll −115.5°, with a 3″ exposed connector and no outlet pipe. **Remember end**, then change the first roll to 10.15° and second to zero. Choose **Straight pipe grades → Also match remembered end**. Use 0.25 in/ft, a 0.4″ maximum miss and 5° angle limit. **Find roll intervals** keeps the first roll fixed and finds no match. **Map both** tests 182 first rolls, eight of which admit a second turn. Choose a sampled match or enter a first roll directly. The map recomputes the continuous second intervals at that value.

![A second sampled fit with the original target in orange](reach/fall-scan.png)

For a harder example set both miss limits to zero. No first-roll sample matches. Enter **23.456** anyway. The reachable turn is −115.5° and both errors are zero to the displayed precision. **Apply & pin first elbow** keeps that first setting, leaving a single row. The trap and cuts stay fixed during the search.

Run `npm run reach -- examples/fall-scan.json` for the empty scan and the exact probe. The scan includes both endpoints, 179 interior samples and the accepted first roll when eligible and distinct. It leaves angles between samples open. A fixed first roll needs just one row. Change the limits to 0.4 and 5, and replace `"roll": 23.456` with `"rank": 2` to query the second sampled match. Each reported example gives its replayed outlet errors. Supply `turn` with either selection to apply it.

## Recovering a pair from the outlet

Repeat the [zero-tolerance example](#sampling-both-rolls-against-the-remembered-end) and click **Try recovered pair**. The 182 tested first rolls still give no hits. A separate geometric calculation recovers the first angle 23.456° and second −115.5° without either as a search input. Inspect the blue preview and pin the first elbow to keep it.

![Recovery after all grid rows missed](reach/center-window.png)

The redirection point we use is the theoretical intersection of the two axes of the second bend. Let P and u be the requested end and unit direction. Let L be the face leg plus exposed tail. The requested intersection is Q = P − Lu. For fixed lengths the actual intersection traces a circle as the first joint rotates. With position allowance p and direction allowance d, a matching intersection must be within p + 2L sin(d/2) of Q by the triangle inequality. The solver pads this radius outward by 10⁻⁸ inches plus L times 10⁻⁷ degrees converted to radians. It clips the surviving circle arcs to the available first-roll range.

Violet shows this outer bound. It can include settings that fail. The nearest phase, arc ends, midpoints and current angle inside the bound are separate probes. Each proposed turn must still satisfy the actual position, direction, connector and exit tests. A failed probe leaves other angles in its interval open. The numbers apply to the selected nominal geometry.

Run `npm run reach -- examples/center-window.json` to reproduce. The first placement provides a known end to remember. Only its point and axis survive as the target after repositioning. The final command contains no proposed angles. Add `"recovered": true, "pin": "first"` there to accept the best replayed probe and pin its first elbow.

### Moving both elbows together

Choose **Map both** with **Also match remembered end** checked. Use the [same planted end](#recovering-a-pair-from-the-outlet) with a 0.4″ miss and 5° direction allowance. Enter 23.456° in First roll and −115.5° in Trial roll. The new lower slider sweeps from 20.20944° to 26.70256° with the second setting unchanged. The blue assembly stays a preview until you apply. Pinning the first elbow removes that slider.

![Sweep under the two second-roll controls](reach/fall-band.png)

The second elbow moves in space as you swing the first. Its setting relative to the connector stays the same. A part marked installed stays in its original place. Each interval comes from intersecting four limits. The connector restricts the first roll. The point and direction move in circles, and the exit axis must stay inside the cone around vertical down for the requested fall. This gives all first settings for this one second setting. Changing the second may give more.

Run `npm run reach -- examples/fall-band.json` to list the intervals. Add `"roll": 21, "pin": "first"` to the last command to try and keep 21°. Application replays the point, direction, fall and lock checks.

### Checking between samples

Repeat the [previous case](#moving-both-elbows-together) and choose **Check between samples**. Each first roll from 19.375593° through 27.231124° (rounded for display) has at least one second setting. Use **Low**, **Middle** or **High**, then inspect the second setting or pin the first part. The slider can jump from one witness to the next. It proves no continuous path between them.

![High-end preview and widths for both rolls](reach/fall-coverage.png)

The report divides the 176.624058° connector range into widths. For this example, 7.855531° is covered, 168.766953° is excluded and 0.001574° remains unresolved in two slivers at the edges. Width measures first-angle travel. A single exact fit can have zero width. Use **Try recovered pair** for that case.

Run `npm run reach -- examples/fall-coverage.json`. Each covered cell includes a constant second setting that passes the first-angle interval test over the whole cell. Add `"roll": 19.5, "pin": "first"` to apply a checked pair. The default subdivision budget is 512 cells and the stopping width is 0.001°. Change `budget` or `resolution` in the command. Pending cells and cells stopped at the width limit both contribute to unresolved travel. The direct probe runs even at zero budget.

The search starts inside the bend-center bound. Move any candidate to a cell midpoint without changing its relative second setting. For cell half-width h, the axis moves by at most h and its vertical component changes by at most c = 2 sin(h/2). The endpoint moves by at most c times an upper bound on radius, the center spacing times sin(bend angle) plus the outlet leg including tail times sin(twice that angle). If the three widened constraints share no second angle there, the cell is excluded. Otherwise the solver looks for a first-angle interval covering that cell using the actual limits. It subdivides where the two tests leave a gap. Outward numerical guards protect the exclusion step. Cell boundaries are shared and every selected pair is checked again.

## Recover a missed pair demo

Open **/?demo=recover** directly or select **Recover a missed pair** in a fresh lab. This tab has separate demo storage. Export to keep a copy. The fixture uses the [same saved end and two dry joints](#recovering-a-pair-from-the-outlet) as the CLI. The solver receives only the target point and axis, the accepted start and the limits.

![A match between samples](reach/recover-demo.png)

1. **Exact end** shows the separately recovered 23.456° / −115.5° pair in blue. None of the 182 tested first rolls matched. The sampled map and the geometric solution are separate.
2. Select **0.4″ and 5°**. The chart now has eight matching sampled first rolls. Scroll to **Covered first rolls**. Pick **High** and then **Apply & pin first elbow**. The 27.23112° setting is saved in the demo tab.
3. Reload. The first roll is held. Choose **Exact end** to see the effect of that pin. Return to **0.4″ and 5°**, move the second slider, choose **Apply turn**, and save. Only the second roll should change. Return to the lab to resume your original job.

These are illustrative allowances at ¼ in/ft minimum connector and exit fall. They do not establish tolerances for gluing a real joint.

## Fall under roll error

Start with two 45° elbows, trap enabled at 0°, a 1″ exposed lead, 3″ connector showing, first roll 0° and second −17°. Remember the end. In **Straight pipe grades**, enable **Also match remembered end**, set 0.4″ and 5° limits, and choose **Check roll errors**. Use ±0.5° on each. Reproduce via `npm run reach -- examples/fall-error.json`.

![Nominal end remains in range while the exit loses fall](reach/fall-error.png)

The nominal exit gives 0.262234 in/ft. An actual placement at −0.5° / −16.5° gives 0.226082 in/ft, short by 0.023918 in/ft. The entire error box still meets the end limits. The minimum fall and outlet tests answer different questions. Each line reports its own worst setting. A pin removes drift for the held prefix. The checker follows the blue trial, or the accepted placement if there is no trial. Only explicit Apply changes the job.

For bend angle a, let c = cos a and s = sin a. The least fall maximizes the vertical component z. With a vertical inlet the connector z is constant and exit z = −c² − s² cos t, where t is the second setting. With the horizontal trap outlet and first roll b the connector has z = −s cos b and the exit has z = cs (cos t − 1) cos b + s sin t sin b. On each edge of the error rectangle this is a constant plus one sinusoid. Check endpoints and its peak. At an interior stationary point in b, exit z is plus or minus √(1 − (c² + s² cos t)²). For the two supported angles c² ≥ s². Interior extrema or collapse therefore require a multiple of 180° in t. Check those lines too, including when an interval wraps.

The two direction checks use fixed cuts. The separate remembered-end report uses the [joint error bounds](#checking-simultaneous-setting-error) and can remain unresolved. No fitting-curve, lead, trap pitch or code assessment is included.

### Correcting the second setting

In [the −17° example](#fall-under-roll-error), the second elbow can keep fall if set between −24.073315° and −17.818069° (rounded) while meeting the nominal target. The displayed interval accounts for ±0.5° at both joints for **fall**. End tolerance over those errors is checked separately on the button's proposed setting.

Select **Preview −20.94569°**. The worst exit now gives 0.352249 in/ft. The connector and the end check also pass. To keep it, apply the turn. When using **Map both**, you can pin the proposed first roll as usual. A first pin leaves only second-setting error to check. Run `npm run reach -- examples/fall-range.json` to list the intervals, witnesses and separate end verdicts without changing the job.

![Previewing a setting that keeps the minimum fall](reach/fall-range.png)

If the connector can miss, turning the second elbow cannot fix that. Otherwise for a horizontal trap start the first-angle range is confined to ±90°. At fixed second setting the exit vertical component is A cos b + B sin b with A ≤ 0. Its maximum over this first-angle range is attained at an endpoint because any interior stationary point is a minimum or the expression is flat. For a vertical start the grades are independent of b. Intersect the allowed second settings at both endpoints after shortening each arc at each end by the second-setting error. The ±180° seam is inside a wrapped arc and a whole circle has no boundary to shorten. Finally intersect with the nominal target limits where selected.

### Keeping both fall and outlet through errors

In the [same −17° case](#correcting-the-second-setting), choose **Keep both fall and end under error**. It tightens the range to a verified −23.548736° through −17.818069° with 0.001527° still unresolved. Preview −20.6834° for a worst exit of 0.34302 in/ft. Check the trial before applying. Editing the error limits clears this result.

![Range that covers both checks](reach/fall-envelope.png)

Run `npm run reach -- examples/fall-envelope.json`. Each interval already keeps both grades throughout the roll errors and meets the nominal end. For each smaller cell of half-width h, the solver checks its middle setting with second uncertainty widened by h. A passing box covers all allowed errors for the whole cell. To exclude a cell it looks for an actual error at the middle whose miss persists when shifted by up to h. The end displacement from shifting is at most 2 × outlet leg including tail × sin(bend angle) × sin(h/2), and the axis turns at most h. The same relative error then demonstrates failure at each setting. Uncertain cells are split until the width or budget stop. The command defaults to 256 cells and 0.001° resolution. Each coverage check uses up to 64 error boxes, each exclusion check up to 16. Budget zero keeps the separate nominal choices and leaves their intervals unresolved.

### Checking connector marks for fall and end

Open **Try connector marks** under **Check roll errors** in the [−17° example](#fall-under-roll-error). Enter 7.5″ for the full straight-pipe circumference. Choose **Check marks for fall and end**. The first proposed roll remains at zero. The calculation includes the stated ±0.5° errors on both dry rolls.

![Checking the tape increments for both limits](reach/fall-ticks.png)

Look downstream along the connector. The zero reference is the first inlet axis projected into the connector cross-section. For this horizontal trap start, clockwise distances correspond to negative second turns. A vertical start reverses that relationship. Use loose pipe for a connector that will be hidden between sockets. Use the straight pipe circumference, measured separately from its cut length.

|Mark clockwise|Second turn|Least exit fall, in/ft|
|---|---:|---:|
|⅜″|−18°|0.25548|
|7/16″|−21°|0.35417|

Both pass the end and fall checks. At 1/16″, each tick is 3° and 2 of 120 signed marks pass. At 1/32″ the −19.5° and −22.5° marks also pass. Select a mark to preview. **Apply turn** and **Save** keep the pose. The wrap measurement is temporary.

Run `npm run reach -- examples/fall-ticks.json`. Positive inches are clockwise, negative counterclockwise, and a held setting has no new mark. Each tick is checked directly, including marks in regions where the continuous calculation stopped early. An unresolved error bound is counted separately. A zero count applies only to this first setting, grid and stated limits.

### Trying both tape marks under error

Keep the [connector example](#checking-connector-marks-for-fall-and-end), set the lead wrap to 7.5″ too and use 1/16″ marks. Choose **Try both marks together**. The solver checks 120 × 120 combinations. Five keep fall and outlet limits for the stated errors. The first two leave the lead at zero. The next three move the lead by one tick. Look downstream from each inlet and use the indicated zero for each pipe.

![Two marks proposed together on the dry joints](reach/fall-pairs.png)

Preview the third pair, 1/16″ clockwise on the lead and 7/16″ clockwise on the connector. That sets 3° / −21° and gives 0.50968 in/ft least exit fall. Apply and pin the first elbow. Repeat the comparison. Only the 120 connector marks remain to be checked. The calculation ignores first-roll error once pinned. A missing lead preserves the first angle without installing a pin.

Run `npm run reach -- examples/fall-pairs.json`. Add `"rank": 3, "pin": "first"` to the last command to accept the third pair. Up to six verified pairs are sorted by nominal outlet distance, then direction miss and angles. Optional `budget` counts pairs, stopping before any row it cannot finish. Pending pairs were never checked. Unresolved pairs were checked but the error bound did not settle. The full grid is limited to 100,000 combinations. Measurements are temporary.

### Comparing the five roll allowances

Repeat [the two-wrap check](#trying-both-tape-marks-under-error) and choose **Compare roll error allowances**. The list stays in order of nominal outlet distance. Each row can preview the corresponding pair. The two free settings may each deviate by the displayed half-width, independently and in either direction. Lengths and trap heading stay fixed. A pin removes error from the held prefix.

|Pair|First / second (°)|Verified through ±°|Failure by ±°|Failing check|
|---|---|---:|---:|---|
|1|0 / −18|0.57334|0.57350|Exit fall|
|2|0 / −21|1.74910|1.74926|Exit fall|
|3|3 / −21|1.84333|1.84348|Position|
|4|3 / −18|1.20928|1.20943|Position|
|5|3 / −15|0.55218|0.55234|Position|

![Five choices and allowance brackets](reach/roll-allowance.png)

Pair 3 has the largest verified allowance among these five. Its nominal outlet misses by 0.18541″. At 4.84347534° / −19.15652466° the miss grows to 0.40001161″, just beyond the 0.4″ limit. Pair 1 is closest to the nominal end but has less room for error. These are mathematical limits for the specified geometry and checks. They say nothing about physical socket play, access or code compliance.

Run `npm run reach -- examples/roll-allowance.json`. Use `rollAllowance` to check only the accepted pose. The default cap is 10° with up to 16 bisections. A verified box contains every smaller box. A demonstrated failure remains inside every larger one. The reported lower bound is rounded down and the failing width up in the UI. Zero refinements retains the initial checks. A cap or unresolved interval without a demonstrated failure never supplies a failing bound. Only the listed pairs are compared, up to six. A leader requires a verified lower bound greater than every other failing upper bound. Preview and apply use the original error settings.

### Searching beyond the six nearest pairs

Use the [two tape marks](#trying-both-tape-marks-under-error) example with the saved second setting changed from −17° to −15° before remembering. Widen the illustrative outlet limits to 1.2″ and 20°. Keep ±0.5° on each roll, ¼ in/ft minimum and both 7.5″ wraps in sixteenths. Click **Search full tape grid** after **Try both marks together**. The loose limits expose how the ranking changes. They are not installation tolerances.

![Full grid result with the widest verified allowance](reach/grid-allowance.png)

Of 14,400 pairs, 75 pass. The strongest allowance belongs to number 13 by nominal distance. Choose its ⅛″ / 11/16″ clockwise marks and preview the 6° / −33° pair. Its nominal miss is 0.27784″. Both free rolls tolerate ±8.75234° independently. The direction test fails by ±8.75249°. Every other eligible pair has a demonstrated miss by ±8.53926°. Pinning the first leaves a one-dimensional connector comparison.

Run `npm run reach -- examples/grid-allowance.json`. Add `"rank": 1, "pin": "first"` to the last command to keep the widest verified option. Here rank follows decreasing verified allowance. The CLI also returns each option's nominal rank. The earlier `fallPairs` command still orders by nominal distance.

The eligibility budget and 100,000-pair grid limit are unchanged. The second stage compares at most 128 eligible pairs by default, closest nominal settings first. The CLI accepts `refinePairs` from 0 through 512. It retains an eligible example even if the refinement budget is zero. Any pending grid rows, uncertain eligibility or unranked eligible choices prevent a grid-wide leader claim. Where all have been considered, the best verified width must exceed every other demonstrated failing width. Caps and overlapping brackets can leave the result undecided.

## Exploring the tape grid

Open **/?demo=grid** or choose **Explore the tape grid** from the lab. The solid assembly is a preview. **Show accepted** returns the 3D view to the saved pose. The orange ring marks the remembered end.

![Tape grid and 3D assembly before pinning](reach/grid-demo.png)

1. Choose **Closest end** for 0° / −15°, then **Widest allowance** for 6° / −33°. The second choice trades 0.2778″ of position and 13.0236° of direction for much more freedom at both joints.
2. Pick any dot or use the arrows in allowance order. Each tick is 1/16″ around a 7½″ wrap. Read the lead up the vertical axis and connector along the horizontal. Positive marks run clockwise looking downstream. Expand the measuring references for the two different zeros.
3. On **Widest allowance**, choose **Apply & pin first**. The first roll stays at 6° and the grid becomes a single row of 11 choices. Reload, try another second roll, then **Apply** to keep it. **Release first pin** keeps the angles and reopens both joints.

This tab saves the demo separately from your regular job. The chart shows 75 discrete settings from the 14,400-pair example above. Dots pass the ¼ in/ft connector and exit minimum and the deliberately loose 1.2″ / 20° end limits with independent ±0.5° errors on free joints. Darker dots have greater verified allowance within the displayed set. Empty spaces make no claim about intermediate angles. These are nominal geometry checks only.

### See the setting that misses

Choose **Widest allowance** with both joints free, then **See miss**. The dots and tape marks still describe the intended pair. The model shows a demonstrated miss with the first roll shifted by +8.752487° and the second by −8.752487°. The axis error reaches 20.00002104°, just beyond 20°. The detailed readout shows the excess even when the compact metrics round to the limit. For this pair every combination inside ±8.7523° passes. The exact boundary lies between the proven width and the demonstrated miss.

Choose **Back to pair** to restore the nominal trial. A miss can never be applied or pinned. After pinning the first elbow its error stays at zero, including in the failure example. A setting without a demonstrated failure has no miss to display.

### Record the actual glued angle

In **/?demo=grid**, start with both joints free. Open **Record a glued first elbow**, enter **6.375** and choose **Preview**. Check the actual first angle and the accepted second angle. Only **Record as installed** saves the measurement. This represents work already done. The record keeps the previous second roll and target even if they no longer work together.

There are 11 verified second marks in this example. **Widest allowance** suggests −30°. Apply it and reload. The first roll remains 6.375°, without rounding to a tape tick. To correct a mistaken measurement, open **Installed first elbow**, choose **Correct installed record** and confirm. That leaves a pin. **Release first pin** is a separate action.

Try **17.75°** instead. No connector tick passes with the ±0.5° error allowance, although the nominal second roll can run from about −41.2689° to −38.7947°. At **100°** the connector itself misses the minimum fall. Turning only the exit cannot repair that. All three trials use the same remembered end, cuts and generous demo tolerances.

### Recover a second roll between marks

After recording **17.75°**, the 1/16″ grid is empty. Choose **Preview −40.0318°**, then **Apply second roll** to keep the midpoint. Reload to see the first elbow still installed at 17.75°. The actual value saved uses the full computed precision. The same fittings, cuts, end and error limits stay in force.

The allowed nominal arc is about −41.268940° to −38.794656°. Allowing ±0.5° of error on the second elbow leaves −40.768940° to −39.294656°. On the example wrap, ticks are 3° apart. Both neighboring ticks (−42° and −39°) are outside this smaller interval. A finer angular reference would be needed to set the trial in practice.

Run `npm run reach -- examples/fixed-turn.json` for the interval and midpoint replay. This CLI example uses a pin. Add `"turn": -40` to the final command to apply an exact user choice. The command requires a held first joint and an adjustable second. It intersects the point, direction and fall arcs at the fixed cuts, joins pieces across ±180° and removes the specified error from each physical boundary. A full circle has no boundary. The applied turn is rechecked over its full error interval. An unresolved replay cannot be applied.

## Adjusting the connector after the first elbow is glued

Run `npm run reach -- examples/connector-turn.json`. This time the first roll is 18°. The original 4½″ connector has **no second roll** satisfying the demo end and fall limits with ±0.5° setting error. Keeping the first elbow fixed and shortening the connector changes that result.

- The best axial alignment uses a 4.225158″ cut, including two ¾″ insertions. The exposed length is 2.725158″. Even with ±1/32″ saw error, the available second settings run from about −40.72667° to −38.56252°.
- To test an ordinary tape mark, add `"cut": 4.25` to the last command. The interval changes. Add `"turn": -39` as well to apply that checked pair. The first roll, outlet pipe length and remembered target stay fixed.
- `minCut` and `maxCut` bound total cut lengths, including error. Defaults span 1½″ to 13½″. The example caps the stock at the original 4½″. The existing cut is treated as measured, so only the proposed cut incurs new saw error. The CLI uses a pin and also accepts a saved installation. The connector and second elbow must remain free.

The second elbow turns around the connector axis **v**. Every possible outlet direction has the same projection onto **v**, equal to the cosine of the bend angle. Moving the connector cut translates the end along **v** without changing direction or fall. The squared miss is the sum of the squared axial and transverse errors. The same cut minimizes the axial error for **every** turn. Clamp the aligned length to the allowed stock range after reserving saw tolerance at both ends. The farther extreme cut then gives the joint angle window for the entire saw range. The independent error check must also pass at both extreme cuts before application. For any fixed turn, distance is convex in length, so those checks cover intermediate lengths too.

These are model dimensions at full insertion. No allowance for real hub play, kerf, working room or installation approval is implied.

### Compare shorter pieces in 3D

Start with both joints free and the 4½″ connector in **/?demo=grid**. Record the first elbow as installed at **18°**. Choose **Compare cuts below 4½″**. Allowing ±1/32″ saw error and ±0.5° second roll error, two of 5,640 cut and wrap combinations work. Both use the 13/16″ clockwise wrap mark (−39°). The longer cut comes first.

![Preview of a shorter connector with the glued first elbow held](reach/shorter.png)

**Show accepted** compares against the current assembly. Use the arrows for 4¼″ or 4 3/16″. **Cancel** leaves the job alone. **Apply cut & roll** keeps the chosen nominal dimensions in this tab. After applying 4¼″ and reloading, the stock comparison offers only 4 3/16″. As with a measured part, subsequent roll-only studies hold the new cut at its saved length. The two-error check applies to the cut and roll proposed together.

The grid uses 1/16″ ticks for both cut and wrap. Each candidate must fit between the two socket stops with its full saw allowance and cannot exceed the current stock. If no pair qualifies, the result distinguishes an available continuous solution, a failed connector grade and a lack of verified continuous choices. Returning to the uncut example requires a fresh isolated session.

### When both marks miss

Repeat the preceding comparison in a fresh demo tab with **18.25°** installed. No 1/16″ pair survives. **Compare cuts below 4½″** shows a model-only preview with a 4.2188239″ cut and a −40.6825888° turn. The surviving interval at that cut is only about 0.00304° wide after reserving ±1/32″ saw error and ±0.5° roll error. The display rounds the numbers. Applying the model retains their full precision and keeps the installation.

The nearest marks are **4¼″ and −42°**. Even before adding errors, their outlet direction misses by 20.576883°, over the 20° demo limit. The small theoretical interval does not establish that actual fittings can be placed to this precision. Check measured parts, socket seating and available instruments.

To reproduce, change the first-roll placement after `remember` in `examples/connector-turn.json` from 18 to 18.25. Run the CLI on that copy. Compare the result with `"cut": 4.25` and `"turn": -42` added to the last command. The rounded combination is rejected.

### Cut range at one roll

Run `npm run reach -- examples/cut-window.json`, or follow [the shorter-piece comparison](#compare-shorter-pieces-in-3d). A held first elbow at 18° and second roll at −39° allow nominal cuts from about 4.143900″ to 4.306417″. The 4¼″ choice has 0.056417″ of additional room toward the nearest limit after reserving the errors. The same interval contains 4 3/16″. A negative CLI margin means the selected length is outside the interval.

At 18.25° with the second roll fixed at −40.68258879992144°, the range shrinks to 4.218283″–4.219365″ with no 1/16″ mark. These intervals hold for one selected roll and the given error bounds. They cannot be freely combined with a roll range computed at another cut.

The peak lateral miss is perpendicular to the connector axis. Its square varies as a constant plus a sinusoid of the second turn. Evaluate both ends of the allowed error arc and any interior maximum. Check direction the same way using the squared chord between unit axes, and check both falls. The square root of the remaining squared position allowance gives the acceptable axial error. Subtract the saw allowance and intersect with the stock limits, also reduced at both ends. The displayed endpoints are rounded floating-point results. Using a boundary on actual parts calls for independent measurement.

## Finish from a fixed first elbow

The main lab at **/** uses your own remembered outlet. Open **Finish from a fixed first elbow** below **Remember end**. Both supported 2″ ABS bend pairs work with or without the trap. The accepted assembly remains solid. The blue preview is a proposed change.

![Comparing a new connector cut to the accepted assembly](reach/lab-connector.png)

To repeat the 18° trial in an empty job, add the trap and set first roll to 0° and second roll to −15°. Keep the 3″ gap. Choose **Remember end**, change the first roll to 18° and **Pin** the first elbow. Use **Installed** only to record a part that is already glued.

1. Enter 4.5″ maximum stock, ±0.03125″ saw error, ±0.5° roll error, 0.25 in/ft minimum fall, 1.2″ end miss and 20° axis error. These last two limits are deliberately loose for the example.
2. Choose **Compare connector cuts**. The measured pipe takes priority when usable. It has no saw error. Changing stock affects only the alternative cut, which reserves error at both ends. The link and tail stay as measured.
3. In this example the existing length misses. The proposed cut is about 4.2251584″ including both insertions. Adjust the second roll to −39° and compare the extreme cuts. Each row gives upper bounds on point and direction error over the full requested roll error.
4. Discard to keep the assembly unchanged. Apply a new cut and **Save**, or pin it to keep the new connector and its upstream parts fixed. Pinning saves automatically. A held connector leaves only the free second roll available.

Changes to the job, remembered outlet or comparison limits clear the proposal. Saved jobs keep geometry, locks and the remembered outlet. Re-enter comparison allowances for a new session. This check covers the connector and the exit direction. It excludes fitting curves, trap pitch, conflicts with other objects, and installation or code approval.

## Choosing a cut and a roll together

In the fixed-first example above, choose the new cut option. Each teal bar shows the allowable cuts at one of 81 second rolls. The horizontal dashed line is the aligned cut. Tap the chart or enter exact values between bars. The orange dot is the trial. The solid assembly and bottom measurements remain as saved until you apply a trial.

![New connector cut at 4¼″ and second roll at −39°](reach/cut-map.png)

At −39°, open the 1/16″ menu and choose 4¼″. This leaves 2¾″ exposed. The nearer limit is about 0.0564″ beyond the chosen cut after accounting for both errors. A changed roll keeps the typed length. If it falls outside the new interval, choose another mark or **Use aligned cut**. The interval along the bottom axis includes all lengths. A particular cut may need a much smaller roll interval.

The display samples only for drawing. Each selection is evaluated at its own roll, then replayed at the shortest and longest cuts over the whole second-roll error arc before applying. With the first roll at 18.25°, even the aligned solution has very little margin. A continuous range can exist while the 1/16″ menu has no usable mark.

## Finding a first roll before pinning

Run `npm run reach -- examples/search-connector.json`. This remembers a target, moves both elbows and replaces the pipe with a 4¾″ piece. The CLI searches using only the remembered point and direction, present assembly and limits. In this example the first elbow setting is assumed exact. The second can vary by ±0.5° and a new cut by ±1/32″. The minimum fall is ¼″ per foot for the connector and exit.

| First roll probe | Measured pipe | New stock up to 4½″ |
| --- | --- | --- |
| 23.456° | Outside the center bound | 4¼″ at −75° verified |
| 22.31854° | Outside the center bound | No verified turn at the lower bound |
| 24.59346° | Outside the center bound | No verified turn at the upper bound |

At the first probe, the nominal second-turn window is about −75.9142° to −74.0858°. The first-roll range is only an outer bound. A roll within it still has to pass the simultaneous checks. The output keeps the best verified candidate even when coverage is incomplete. Measured cuts rank first, then wider verified second-turn intervals. The rank is local to tried settings. A miss within the budget does not prove infeasibility.

To apply, put the returned `best` object in the last command as `choice` and optionally add `"pin": "first"` to that command. This replays the selected measurements before updating the assembly. Only the requested pin is saved. Leave out `choice` to query without changing the job. The budget counts first-roll probes from 0 to 513.

**Geometry.** Subtract the exit leg along the target axis from the goal and measure the resulting vector q from the first elbow center. Point tolerance and the maximum movement of the exit leg together give a radius R. At center spacing D along connector direction v, a necessary condition is q·v ≥ (D² + |q|² − R²) / (2D). Minimize this threshold by clamping √max(0, |q|² − R²) to the possible positive distances. This single circle test covers an entire range of lengths. Repeat for both saw extremes and intersect the resulting ranges with the bend-angle constraint and connector fall. Probing the projected direction before subdivision helps find tight fits away from regular marks. The original trap, lead and tail stay in place throughout.

## Previewing both elbows in the lab

In a fresh lab, add the trap. Set the first roll to 23.456°, the gap to 2.75″ and the second roll to −75°. Choose **Remember end**. Now try starting from −28°, 3.25″ and 0°. Leave both elbows free.

1. Open **Find both rolls and a connector cut** below the target controls. Set maximum stock to 4.5″ and roll error to 0.5°. Keep ±1/32″ for the saw, 1/16″ for end miss, 1° for the axis and ¼″ per foot for fall.
2. Choose **Find connector options**. Inspect the blue trial. The ranked list gives the type of pipe, first roll, second roll and total cut. A first roll can have several second-turn arcs. The count at the top counts each tested first setting once. The first elbow is assumed to be placed exactly. The stated roll error applies to the second.
3. Try −28° as the first roll. Then type 23.45789° to try a setting between probes. The selected first setting is held during the calculation only. You can discard the whole comparison.
4. Select the top result again. Set the cut to 4.25″ and second roll to −75°. Choose **Apply & pin first elbow only**. Reload. Only the first elbow and its upstream parts are held. Now open **Finish from a fixed first elbow** and compare again. The accepted pipe is offered for reuse.

![Comparing free elbow settings in the lab](reach/first-options.png)

The model treats the current cut as measured during reuse. A proposed stock cut includes its saw allowance until applied. If you are still choosing how to cut, keep it as a trial. A pin records an intended setting and can be released. Recording a part as installed remains a separate decision.

## Checking both rolls and a new cut

Use the preceding example or run `npm run reach -- examples/connector-error.json`. The new **First roll ±** field defaults to 0°. A pinned or installed first elbow has no adjustable roll. The **Second roll ±** field applies to the second elbow only.

| Trial on the 4¼″ cut at 23.456° and −75° | Result with ±1/32″ saw and ±0.5° second roll |
| --- | --- |
| ±0.4° first roll | Checked upper bound on miss is 0.060192″, inside 1/16″ |
| ±0.5° first roll | At a 4.21875″ cut, 22.956° and −75.5°, the miss reaches about 0.068957″ |

Set the first allowance to 0.5° and run the comparison. Type the nominal 23.456°, −75° and 4.25″ to reproduce the failure. Reduce the allowance to 0.4° and compare again. The ranked list contains checked midpoints. A missing row leaves other settings open. The chart and cut range still assume the first setting is exact. The combined check runs independently on the actual selection before either apply button or pin is allowed.

The connector moves the endpoint linearly for any fixed pair of roll angles. Bounding point miss at both length extremes covers every intermediate cut. The algorithm bounds the full angular rectangle at each extreme by subdivision and also checks the worst connector and exit grades. If the checker cannot resolve the box within its budget the proposal is withheld. Reusing measured pipe removes saw error. Model allowances are illustrative and require confirmation against the actual parts.

## Try a shorter connector

Open **Try a shorter connector** from the lab, or use `/?demo=connector`. This demo has a separate save in the current tab. The trap heading stays fixed. The solid 4¾″ trial assembly starts off target. Blue shows the proposed route to the remembered outlet.

![A shorter cut proposed for the same end](reach/shorter-demo.png)

1. Start at **±0.4°**. The search returns a 4¼″ connector with 2¾″ exposed, and the two placement angles appear above the other controls.
2. Tap **±0.5°**. The demo tests the same proposal with a larger first-roll error. The failure message gives a specific saw cut, both actual angles and the resulting miss. The solid assembly remains unchanged.
3. Go back to **±0.4°**, then **Apply & pin first**. The demo applies the checked assembly, holds the first elbow and searches the free remainder again. The accepted connector is now treated as measured. The first roll is held exactly.
4. Reload to check the pin. **Restart demo** restores the original problem in this tab. **Return to lab** opens the main locally saved job.

Both settings use the same solver. The demo computes the preferred proposal from the smaller error allowance and rechecks it when the allowance changes. A failed proposal leaves other possible turns and cuts unresolved. The example illustrates geometry, without clearance or code approval.

## How much cut adjustment remains?

Run `npm run reach -- examples/combined-window.json`. This keeps both nominal rolls at 23.456° and −75° and asks how much a planned cut may vary while still allowing ±0.4° and ±0.5° roll error and ±1/32″ on the saw.

| Check | Nominal connector cut including insertions |
| --- | --- |
| Assume first roll is exact | about 4.220312″–4.279688″ |
| Outer bound from three first-roll settings | about 4.245962″–4.253820″ |
| Inside the verified interval, rounded inward | 4.245963″–4.253820″ |
| Verified sixteenth marks | 4¼″ |

Each of the three slices accounts for continuous second-roll error. The intersection is a necessary screen. A candidate length is accepted only after a separate check over both continuous roll errors at both saw extremes. If two nominal cuts pass, all lengths between them pass by convexity of the endpoint distance at each fixed angular setting. Both grades are independent of that length.

The budget counts full candidate checks separately from the three screens. At zero it returns only the outer bound, with no verified cut. One check can preserve a single witness. Raising the budget can extend the inner range. Narrow strips between inner and outer bounds remain unresolved, even if rounding makes them appear identical. The printed precision shows modeled differences. It does not describe the precision available with actual pipe.

## Choosing a verified tape mark

In the shorter connector demo (`/?demo=connector`), choose **±0.4°** and scroll to the cut chart. The chart shows a first roll held exactly at the selected value. The green-edged readout below it and the 1/16″ menu account for both roll errors and the saw. The outer bound may include unresolved lengths. Endpoint labels on the checked interval round inward.

![Checking both rolls before choosing a 1/16″ cut](reach/checked-cuts.png)

- With the second roll at −75°, choose 4¼″. The proposed cut is checked again before it can be applied.
- Type −75.35°. The same mark now misses. There is still room between about 4.251241″ and 4.252343″. Choose **Use checked midpoint** or type 4.252″. Neither choice changes the saved assembly until you apply it.
- Switch to ±0.5° at the original −75° setting. The tested slices have no common cut. Other settings remain a separate question.

The menu contains only marks in the verified inner interval. You can still type a value near an uncertain edge. The full check at that value decides whether the trial can be applied. After pinning the first elbow the fixed-roll comparison takes over.

## Keep the cut and turn the elbow

Run `npm run reach -- examples/combined-turn.json`. The cut stays at 4¼″. The requested −75.35° second roll misses under the example allowances. At 48 angular checks the solver finds a verified interval from about −75.28344° to −74.73674°. A +0.06656° adjustment reaches the nearest checked edge. For more room on either side, try −75°. The small strips beside the checked range remain unresolved.

| First roll assumption | Second roll | Result |
| --- | --- | --- |
| 23.456° ±0.4° | −75.35° ±0.5° | A possible outlet miss exceeds 1/16″ |
| 23.456° ±0.4° | −75° ±0.5° | Both saw extremes checked |
| 23.456° ±0.5° | Adjustable | Tested first-roll slices share no second turn for this cut |

To try the existing measured connector instead, omit `cut`. The solver uses the current pipe length with zero saw error. A pinned or installed first elbow stays at its recorded angle. Copy the returned `best` object as the `choice` of a `searchConnector` command with the same allowances to replay and optionally pin it.

For a fixed length, intersect the continuous second-roll ranges at the nominal first setting and its two extremes. This is an outer bound. To certify an entire second-roll interval, test its midpoint with the second error increased by half its width, accounting for the full circle. Repeat at both saw extremes over the full first-roll allowance. A failing first-roll witness can shrink the necessary range. Otherwise subdivide. The budget counts interval checks including the initial point probe. Slice construction and final replay are separate. A low budget can return a single checked point with the rest still pending. The closest reported turn is local to the verified set.

## Trying another turn without recutting

In `/?demo=connector`, stay at ±0.4°, type −75.35° for the second roll and keep 4.25″. Choose **Keep cut & find turns**.

![Two checked ways to reuse the chosen length](reach/keep-cut.png)

**Nearest** previews a change of about +0.06656°. **Middle** moves about +0.33991°, leaving approximately 0.27335° on either side in the widest checked interval. Both changes are relative to the original entry. Toggle between them without changing the length or saving anything. The second choice has more angular margin. The displayed digits help compare geometry and do not imply the joint can be set to that precision.

Editing the length, angle or limits clears those choices. For measured pipe the solver uses the actual length without saw error. If the first elbow is pinned, its recorded angle stays fixed. To save a proposal, apply it explicitly before saving or pinning.

## Searching the cut and turn together

This question holds the first elbow at a chosen nominal roll. Both roll errors, the outlet, fall, stock and saw limits stay active. The connector must still be adjustable. Measured reuse is separate.

| First setting | What the solver found |
| --- | --- |
| 23.456° ±0.4° | The 4¼″ mark and a second roll near −75.009° pass. |
| 23.411° ±0.425° | An aligned midpoint misses. Five cells find about 4.255305″ at −74.918515°. The verified margin is extremely small. |
| 23.456° ±0.43° | Three necessary turn ranges overlap, but the available cuts are incompatible. 33 cells leave 17 excluded subintervals and nothing pending. |
| 23.456° ±0.5° | The first-roll slices have no common second turn, even allowing a different length at each slice. |

Run `npm run reach -- examples/recover-pair.json` for the recovery and `npm run reach -- examples/common-pair.json` for the incompatible cuts. Set the recovery budget to 1 to see the remaining intervals. Copy the unrounded `best` into `choice` on a `searchConnector` command with the same allowances to replay. Rounded examples are for inspection.

At each first setting the known best axial cut bounds all possible second turns. Intersect these necessary ranges. A cell with midpoint m and half-width h has a common actual second-roll arc of half-width δ − h when the roll allowance δ is at least h. Every successful nominal pair in that cell must admit one cut across that common arc at every tested first setting. Disjoint length ranges therefore exclude the entire cell. If h exceeds δ, project to m with enlarged bounds for the possible motion and ignore a grade miss at m alone. The algorithm pads these tests outward for roundoff.

A surviving slice intersection still needs a single cut and turn checked over the original simultaneous error box. The first verified pair stops the search. `pending` then includes regions left unexplored, including the region containing the witness. A cell budget or resolution cutoff leaves explicit unknowns. Exclusions apply only to the chosen first setting, part geometry and limits in this numerical model.

## Solve both from the chosen first roll

Open [the connector demo](/?demo=connector). Set first-roll error to 0.425°, find connector options, enter 23.411° for the first roll, then choose **Find a new cut and turn**. This keeps the first setting and varies the length and the loose elbow together. Use **Preview this pair** to see the result in blue. The trial uses the unrounded numbers. The narrow margin in this example makes it a numerical demonstration only.

![A checked cut and turn ready to preview in the connector demo](reach/solve-both.png)

Pin the first elbow to fix just that placement, or pin through the connector to keep its length too. Pinning through the connector removes the new-cut action. Change an input to clear a previous suggestion. With 23.456° and ±0.43°, the available cuts conflict. Try ±0.5° at that setting to see the second-turn ranges separate. Both results leave other first settings open.

## Map first settings for new pipe

Run `npm run reach -- examples/first-map.json`. Ask where the first elbow can land while one cut and second setting still fit the remembered end. The inlet pose, fitting family and outlet requirements stay fixed. Reusing the measured pipe is a separate comparison.

* **Covered** means every nominal first angle in that row works with its one returned pair, including both roll allowances and saw error. Adjacent rows may need different cuts. To try a position, change the last command to `searchConnector`, put the row's full-precision `pair` in `choice` and optionally set its `roll` anywhere in that row. Add `"pin": "first"` on the command to hold just the first elbow.
* **Excluded** means the same actual first angles that all placements in a row must tolerate already rule out all pairs. Outside `possible`, necessary geometry or grade fails. This is limited to the stated parts, stock, error model and outlet.
* **Pending** means the budget or resolution left that range open. A separate `probe` at the projected first angle can establish a single fit even when its neighborhood remains open. The status describes completion of the map.

At ±0.4° the example has ten adjacent checked rows from about 23.3595° to 23.5518°. Two edge strips of about 0.00072° remain open. At ±0.5° no first setting works with these limits. The two halves require the assembly to tolerate actual rolls near 22.956° and 23.956° respectively. Even a perfectly centered cut and turn at those rolls gives a worst outlet miss of at least 0.06277″ or 0.06286″, exceeding 1/16″.

The map shrinks the possible arcs by the first error e before subdivision, joining the dial seam. For a cell of half-width h, try to cover e + h with one pair. When h ≤ e, failure proven even at e − h excludes the entire cell. A failed midpoint alone never suffices. Defaults allow 64 first cells and 16 turn cells per inner search, with a 0.001° first-angle cutoff. Each first cell needs at most two searches plus one separate projected probe per map. Increasing those budgets can still leave unknowns.

## Choose a first setting in 3D

In [the connector demo](/?demo=connector) select **±0.4°** and **Map first rolls for new pipe**. The bar shows the remaining first-angle domain after the necessary geometry check. Teal ranges have checked placements. Gray ranges have been excluded. Expand **Unresolved ranges** to read exact locations of amber slivers that may be smaller than a pixel. The displayed values are rounded.

![First roll map with the low edge of a checked range previewed in 3D](reach/first-settings.png)

Choose the range near 23.410°–23.456°. Try **Low**, **Middle** and **High**, using **Preview placement** each time. Watch both elbows move while the cut stays the same. Try 23.43° in the field for another placement. The single fit in the list has no implied neighborhood. The orange point is the target, the blue trial is the last preview and the lower measurements still describe the accepted job. Apply or pin below when ready. After pinning the first elbow, only the remaining parts can change. Restart and repeat at ±0.5° to see the exclusion.

Changing limits or closing the tool cancels a pending map. The map uses the current first elbow family and fixed inlet geometry. A result for new stock leaves reuse of a measured pipe a separate question.

## Reuse the measured connector

Run `npm run reach -- examples/first-reuse.json` or open [the connector demo](/?demo=connector). Click **±0.5°** then **Map measured pipe**. The starting 4¾″ connector is too long. Discard the comparison. Change **Exposed gap** to 2.75″ to represent an already measured 4¼″ connector. Press **±0.5°** again. Compare **Map first rolls for new pipe** with **Map measured pipe**.

![A measured 4¼ inch connector reaching the target under both roll errors](reach/first-reuse.png)

A new cut has to tolerate ±1/32″ saw variation. An already measured length has no further saw operation, so the same two roll errors allow eight checked rows with that 4¼″ piece. Two narrow edges remain unresolved. If the measurement itself is uncertain, this exact-length assumption may be too optimistic. Use the new-cut analysis with a suitable length allowance instead.

With `mode: "existing"`, the map keeps the full measured length from the assembly and ignores the new stock cap and saw allowance. It checks second turns against the fixed-length orbit and replays the two roll errors together. Previewing or pinning just the first elbow keeps the length while leaving the connector loose. Pin through the connector to hold its placement as well.

## Search the tape before choosing rolls

Run `npm run reach -- examples/mark-search.json`. With ±0.4° first, ±0.5° second, ±1/32″ saw, 1/16″ point and 1° direction limits, only the 4¼″ mark fits. With a 1/8″ point limit, 4 3/16″ and 4 5/16″ also work. At ±0.5° on both rolls and 1/16″ point tolerance the three candidate marks all fail. This calculation concerns nominal sixteenths only.

Back the target up along its axis by the final face leg plus tail. The actual second center lies within the point tolerance plus the direction chord at that length, with small numerical padding. Its distance from the first center equals the cut plus twice the face leg less two socket depths. The reverse triangle inequality bounds the cut before solving either roll. Intersect with stock limits, allow for both saw extremes, then enumerate the remaining sixteenths.

Each returned `best` has a full roll and saw check. For a replay, change the final command to `searchConnector` with the same limits, supply that object as `choice` and optionally add `"pin": "first"`. The nominal cut includes both insertions. A held first roll stays fixed. A held connector cannot be recut.

The defaults try 12 marks nearest the aligned length, 48 first cells per mark and 8 turn cells per search. A projected point can succeed before any subdivision. A found mark stops at one placement. `complete` describes whether every tape mark has a verdict. Inspect `deferred` for untried cuts and `pending` on unresolved rows for first angles still open.

## Preview a tape mark in 3D

Open [the connector demo](/?demo=connector) and select **±0.4°**. Click **Find 1/16″ cuts and rolls**. Preview the 4¼″ cut. The displayed saw range spans 4.21875″ to 4.28125″. Raise **End miss** to 0.125″, find connector options again, and repeat the tape search.

![Three tape marks with separate preview controls and both saw extremes](reach/tape-options.png)

Choose **Preview 4 5/16″**. The face gap is 2 13/16″ because both sockets take ¾″ each. Pin the first elbow, compare connector cuts again, and try the 4¼″ mark. The first elbow stays put. Pin through the connector to hold the cut too.

The lab checks marks in batches of 12 starting near the aligned length. Expand **Other marks** to see which were excluded, unresolved or untried. With a wider end tolerance, use **Check … more marks** to continue the same calculation. An empty list of fits on the tape leaves continuous cuts a separate question.

## Check the trap setting as well

Run `npm run reach -- examples/assembly-check.json`. This checks the accepted assembly against its remembered target. The trap rotates as a single body about its vertical inlet. The level trap link is unchanged. Minimum grade applies only to the connector and exit axis. The trap drawing does not establish a swivel inside the assembly.

At the 4¼″ cut the two roll errors (±0.4° and ±0.5°) and saw error (±1/32″) fit within a 1/16″ point allowance with the trap held. Add ±0.05° at the trap and the short cut at −0.05°, 23.056°, −75.5° misses by 0.07255″. Set `trapError` to 0.005° to try a tighter placement. A measured connector uses `mode: "existing"` and has no new saw error. A pin or installation removes uncertainty at that joint and upstream.

For each pair of actual elbow rolls, the point and axis rotate on horizontal circles. Check the ends of the trap arc and the headings directly opposite each target projection if inside. Point and direction need not peak at the same heading. The two-roll interpolation bound holds at every heading because rotation preserves norms. Saw variation is linear in the endpoint coordinates, so its extremes suffice. A failed sample records an actual pose. Unresolved bounds leave the result open.

## Before pinning the first elbow

In [the connector demo](/?demo=connector), start at **±0.4°** and scroll to **Check trap rotation too** below the second-roll controls. The standard search keeps the trap heading fixed. This extra check includes a whole-trap angular allowance on the selected trial. Try 0.05° and inspect the reported outlet miss. Change to 0.005° to see the passing bounds for the same cut and rolls.

![A small trap rotation causes a miss and blocks the apply buttons](reach/trap-check.png)

While enabled, a miss or an unresolved check disables applying and pinning, including the demo shortcut. Change the trial or switch off the check to return explicitly to the fixed-heading assumption. Preview changes are checked again. A pin at or after the trap keeps its heading fixed. This allowance is a trial input and is not stored with the job.

## Recover a trap heading from the same cuts and rolls

Run `npm run reach -- examples/heading-window.json`. The job starts at −20° with the target stored in world coordinates. The current 4¼″ connector, ±1/32″ saw allowance, both roll settings and ±0.005° trap allowance are fixed inputs. A checked range is approximately 13.1191123° to 13.1302983°. Two boundary strips about 0.0000055° wide remain unresolved. Use the unrounded `best` field as `heading` on the last command and add `"pin": "trap"` to replay with both elbows loose. At ±0.05° no heading in this setup survives the necessary constraints.

Whole-trap rotation leaves both slopes unchanged. At sampled combinations of roll and saw errors the point and axis each trace a circle. Intersect the allowable arcs, joining the dial seam before shrinking by the trap allowance. Each remaining heading interval must still pass the full combined check using the interval's midpoint and its half-width plus the requested error. A failing roll and length can remove further headings using their own circles. A cutoff preserves a checked single heading separately from verified intervals. Pending edges may contain additional placements. A locked trap is checked only at its recorded heading.

## Turn the whole assembly in 3D

Start in [the connector demo](/?demo=connector) at **±0.4°**, and choose **Apply new cut** so the accepted job has the 4¼″ cut. Change **Trap rotation** to −20°. In the connector lab expand **Turn only the trap assembly**. Select **New cut with saw error** and find headings at ±0.005°. The trial rotates all the way back to near 0° without changing the cut, first roll or second roll. Use **Low** and **High** to try the checked edges. At ±0.05° there is no heading under these limits. Measured mode leaves out saw error.

![Accepted assembly and a heading preview at the original outlet](reach/swing.png)

Apply and pin the trap to keep that rotation. Both elbows remain loose. The target stays in the original world coordinates. The heading tool always starts from the accepted geometry, so apply any wanted cut or roll trial first.

## Continuous reach with three rotations

Run `npm run reach -- examples/envelope.json`. The target is a **point**, with outlet direction free. Both cuts stay fixed at 2½″ and 4¼″. At Z = −4½″ the free assembly can reach radii from about 16.20116″ through 17.04603″ from the trap axis. Point (16.5, 2, −4.5) has four answers at two trap headings, 16.87076° and −3.04831°. Each offers two different outlet directions. Point (17, 2, −4.5) lies outside. Add `"rank": 1, "pin": "trap"` to select the first placement and hold the trap alone.

Let K be the radius to the first bend center, D the center distance, L the distance from the second center to the endpoint and a the common bend angle. For directions v and w of the connector and exit, v·w = cos(a). The length B of Dv + Lw therefore satisfies B² = D² + L² + 2DL cos(a). Its projection x onto the trap direction ranges from D cos(a) + L cos(2a) through D cos(a) + L, determined by the second roll alone.

At height h relative to the trap outlet axis, also require x² ≤ B² − h². The vertical section has radius squared K² + B² + 2Kx − h². Any intermediate radius is attainable by turning the loose first elbow, then turning the whole trap to the requested azimuth. The inverse recovers x, the two possible trap headings and the two signs of the second roll. The transverse components then determine the first roll. Coincident paths collapse at tangencies. The envelope describes the free assembly. Returned placements respect held joints and are replayed to within 0.0000001″. No direction constraint, grade, obstruction or installation checks apply to this point-only construction.

## Explore four paths to one point

Open [Outlet explorer](/?demo=volume). Select paths 1 through 4 under **Outlet point**. The heading and two rolls change while the solid preview keeps the outlet at the same XYZ. Compare the outlet axes before choosing a path. The faint assembly shows your last accepted placement. Change X to 17 to see a miss, then restore 16.5. Tap inside the teal section to change elevation and radius, or rotate its bearing. Switch to the 22.5° pair to try a narrower range.

Choose **Pin trap** on a starting path to keep that heading and recover two alternatives. **Pin first elbow** leaves one path to this point. Release pins in reverse order. The section depicts continuous free reach with fixed cuts. The solver checks the exact selected point against the pins. Only Apply or a pin commits a preview. The demo saves separately in this tab. **Return to lab** keeps the original job. These are nominal point fits with unconstrained direction. Check grade and clearance separately.

![Four paths to a common outlet with both cuts fixed](reach/volume.png)

### Move only the loose parts

1. Pin the trap. The bearing slider becomes a choice of bearings. Pick a radius and height inside the diagram. The explorer first previews the nearer side. The other button mirrors the point across the vertical plane through the trap heading. At tangency there is just one bearing. A typed XYZ stays exactly where you set it, even if you need to choose a different bearing to make it reachable.
2. Pin the first elbow. With the pipe lengths fixed, the only adjustment left is rotation of the second elbow. Its outlet follows a circle perpendicular to the connector, centered one exit length times cos(angle) along that axis from the second center. Its radius is the exit length times sin(angle). For the two 45° elbows with no tail this is 1.591″.
3. Tap the dial or enter a roll and press **Preview roll**. Zero is the parallel exit and positive angles run clockwise on this dial. The white ring marks the saved angle. **Apply** updates the assembly and keeps the prefix pinned. Release the first elbow to recover the bearing choices.

### See the remaining movement in 3D

Turn on **3D reach** in the explorer. With all rotations free, use **Top** to see the inner hole and **Front** to see the elevation limits. The initial outer radius is 18.6872″. Pin the trap and the guide changes to a spherical band, 8.983″ from the first elbow center. Every outlet on this band has the same distance to that center because the angle between the connector and exit is fixed. Pin the first elbow as well to see a single purple circle. The lines approximate each shape. The mathematical inverse and final assembly replay decide fits. An unreachable nearby XYZ displays a MISS marker and leaves the last accepted parts intact.

![Reachable band with the trap held and both rolls free](reach/outlet-band.png)

## Which connector lengths reach one point?

Run `npm run reach -- examples/outlet-cuts.json`. The original 4¼″ connector misses (17, 2, −4½). Keeping the 2½″ inlet and the same two elbows, any cut in **[4.3021086343, 5.1591360520]″** can reach the point. The bounds shown here are rounded. Fourteen sixteenth-inch marks fit, from 4 5/16″ to 5⅛″. This is the actual cut including ¾″ in each hub. No kerf, fall, axis or obstacle constraint is applied.

For a bot, add `"cut": 4.3125` to the outletCuts command to list paths. With `"rank": 2, "pin": "pipe"` as in `examples/outlet-pin.json`, the result holds the prefix through the connector at a heading of 8.539639° and a first roll of 9.404981°. The remaining turn is −78.772353°. Supplying a rank always rechecks the cut and target against the current pins.

With the notation of the free envelope, let r be the target radius and h its height relative to the trap outlet axis. For any candidate D compute x = (r² + h² − K² − B²)/(2K). An axial projection between D cos(a) + L cos(2a) and D cos(a) + L permits the two bends. A real bearing requires K + x ≤ r, since K + x is positive. Each boundary gives a quadratic increasing in D on the positive domain. The upper projection and real bearing give lower bounds on D. The lower projection gives an upper bound. Intersect these with 0–12″ of exposed pipe, then add both insertions. With a fixed trap, B equals the distance from the first center to the point and determines D uniquely. A fixed first roll can reject that cut, and a held pipe cannot change length. The solver replays both ends and every reported mark.

### Rescue a missed point in the explorer

Open [Outlet explorer](/?demo=volume), reset, then change X to **17**. The saved 4.25″ connector misses. **Connector cut** shows the shortest and longest lengths that reach the point. Both buttons use full precision. Select **4.3125″** from the tape marks and compare the four paths. You can enter custom lengths in inches. The new cut changes the section, 3D guide, pipe exposure and paths together. The saved assembly stays put until you apply or pin a path.

Choose path 2 and **Pin connector**. This holds the trap, inlet, first elbow and connector. Only the last elbow can turn. A pin is removable. If several pins are present, release the downstream one first. **Use saved** restores the saved length at the current target. **Use accepted end** restores the saved length and point.

![Testing a 4 5/16 inch connector at the same outlet](reach/outlet-cuts.png)

### Keep a placement or bring in a saved job

Choose **Apply** or pin a path first. Under **Accepted assembly**, use **Export accepted** to download `reach-outlet.json`. This exports the last accepted pose, cuts, held parts and any remembered end. A trial, typed miss or unaccepted path stays in the explorer. In the regular lab use **Open** to load the file, check the assembly and **Save** to replace your local copy. The lab checks existing pins and installed records before loading a different assembly.

For the return trip, save a rigid trap job in the lab. Choose **Copy saved lab job** in the explorer. Conflicting locks block replacement. This works on a separate copy in the current tab. A pinned or installed connector keeps its exact cut and all upstream parts. An installed second elbow fixes the outlet too. Make corrections to installed records in the lab. Export changes you want to keep before **Exit copy**. Neither copying nor leaving writes to the lab's saved job.

## Keep the connector and change the inlet link

Run `npm run reach -- examples/inlet-cuts.json`. To reach the same (17, 2, −4½) with the original 4¼″ connector and no tail, the inlet cut can range from about **2.571217299″ to 3.442540462″**. This gives 14 marks, 2⅝″ through 3 7/16″. Add `"cut": 2.625` to see the actual paths, then add `"rank": 1, "pin": "lead"` to accept one and pin through the inlet. Inlet cuts include two ¾″ insertions. The model requires positive inlet exposure and allows up to 36″. When `openLow` is true, 1½″ itself is excluded.

Keeping the connector and outlet fixed makes B constant. For either axial projection limit x the squared range K² + 2Kx + B² increases with K. Invert these bounds at r² + h² and intersect with |K − r| ≤ √(B² − h²) for the bearing. Subtract the trap face radius and first center-to-face length and add the insertions to read the inlet cut. For a fixed trap heading, use the smaller root of the intersection with the sphere of radius B because the axial projection from the first center is positive. Holding the inlet or any later part preserves its existing cut.

### Compare the two cuts in 3D

Set X to 17 in [Outlet explorer](/?demo=volume). Under **Change one cut** compare the two cards. Each shows the accepted length and how many sixteenth-inch choices fit when the other piece stays as saved. Select **Inlet** and 2.625″ to keep the 4.25″ connector, or **Connector** and 4.3125″ to keep the 2.5″ inlet. Switching cards clears the trial. A continuous range can have zero tape marks. An **Over** limit excludes that exact length.

Select **Pin inlet** to keep both the trap orientation and the new inlet. The rolls and connector remain adjustable. **Export accepted** carries the inlet pin into the lab.

![Same outlet with a new inlet link and the original connector](reach/inlet-choice.png)

## Match both XYZ and direction at a fixed exit length

Run `npm run reach -- examples/fixed-exit.json`. Two 22.5° elbows can reach the specified outlet face in two different ways. The example has no outlet pipe. With a tail, the solver retains that exact length. The target array supplies XYZ in inches and an outgoing vector, normalized during the solve. Use `"target": "saved"` for a remembered end.

| Heading | Inlet cut | Connector cut | First roll | Second roll |
|---:|---:|---:|---:|---:|
| −97.9200° | 5.413000″ | 3.708000″ | 41.0400° | −97.8000° |
| −86.5743° | 3.512659″ | 5.660262″ | −57.7805° | 106.0785° |

The order favors the larger minimum exposed length of the two upstream pieces. Add `"rank": 2, "pin": "lead"` to the final command to apply the second placement and hold the inlet.

Subtract the fixed exit along its axis u and the rise datum to locate the second elbow center C. For a candidate trap heading i, project C onto i and call the transverse remainder T. The center distance is |T| / sin(a). The axial projection minus that distance times cos(a) gives the first center radius K. Both cuts follow directly. The remaining constraint is

`cos(a) (i·u − 1) |T| + sin(a) T·u = 0`.

Use the tangent of half the heading offset from C's bearing. The axial projection must be positive, so the search lies in [−1, 1]. Squaring gives a polynomial whose stationary points partition the domain. Horizontal connectors and vertical exits have direct constructions. Rebuild each candidate to discard extraneous roots and preserve pins. Near-identical roots within 0.000005° heading and 0.000005″ in both cuts are grouped. A returned fit must replay within 0.0000001″ and 0.000001°. A numerical miss is limited to this construction. Dimensions are nominal and grades, clearance and assembly sequence are separate checks.

### Compare the two direction matches

Open [Fixed outlet example](/?demo=axis). Two pairs of 22.5° bends, shown in solid and translucent purple, share a common outlet face and axis. Orbit to see the distance between their first centers. Switch paths to make the other one solid. The direction inputs use a vector along outgoing flow. Their displayed values are rounded while the solver retains full precision.

Select the second path and **Pin inlet**. Only that path should remain. **Export accepted** preserves the two new cuts. Release the inlet to recover both alternatives. Uncheck **Match outgoing direction** to explore more paths to the same point with the accepted lengths. Check it again to match the displayed outlet axis while allowing both upstream lengths to change. The direct example uses a separate tab save from the four-path example and the lab.

![Two 22.5 degree paths arrive at one face in the same direction](reach/fixed-exit.png)

### Compare elbow pairs at the same end

Try [Compare elbow pairs](/?demo=swap) or `npm run reach -- examples/exit-families.json`. The input pieces measure 8″ and 9½″. The outlet face and direction stay the same for all three alternatives. Select path 2 to see the 45° pair in solid against the purple 22.5° pair.

| Pair | Inlet cut | Connector cut | Inlet spare | Connector spare | Connector fall |
|---|---:|---:|---:|---:|---:|
| 22.5° | 8″ | 9.5″ | 0″ | 0″ | 4.955 in/ft |
| 45° | 6.2542″ | 8.8523″ | +1.7458″ | +0.6477″ | 3.849 in/ft |
| 45° | 10.8083″ | 3.8380″ | −2.8083″ | +5.6620″ | 7.488 in/ft |

Spare compares the saved pieces with the proposed cuts before kerf. A negative number means that piece is too short. The outlet direction falls 5.048 in/ft. The rigid trap link remains level. No outlet pipe has been added. This checks geometry only. Pinning the first elbow holds its family. In the CLI, use `"rank": 2, "pin": "first"` to choose path 2. To compare your own target, select **Match outgoing direction** and **Compare 22.5° and 45° pairs**.

![A 45° path and a 22.5° path arriving at the same face](reach/exit-families.png)

## Choose both tape marks together

Run `npm run reach -- examples/exit-marks.json`. The exact inlet and connector lengths for path 1 are 2.527″ and 4.276″. Rounding each to the nearest sixteenth picks 2.5″ and 4.25″ and misses the point by 0.051982″. The closest pair for the same joint angles is **2.5625″ and 4.25″**. It moves the outlet by (+0.011479, −0.006533, +0.007505)″, a miss of 0.015191″. The axis is unchanged. The example tolerance of 1/32″ is illustrative.

For every connector mark, project the remaining 3D error onto the unit inlet-link direction. Squared miss is a convex quadratic in the inlet cut, so testing the two bracketing marks suffices. At a stock limit clip to the nearest allowed endpoint. This covers all 576 × 193 pairs here by replaying 255 candidates. The optimum applies only to the selected exact path's rotations and this grid. A held length remains unchanged even between marks.

The command uses the path number from `exitFamilies`. Optional `maxInlet` and `maxConnector` are usable lengths in inches including insertions. The vector is trial minus requested. A tolerance is optional for measurement. To accept this approximate point explicitly, provide a covering `tolerance` and `"apply": true`. With `"pin": "pipe"` this also pins the measured connector. This is a nominal check without saw, kerf or dry-joint errors.

## Preview the measured pair in 3D

Open `/?demo=tape` or check **Try 1/16″ tape marks** on a direction fit. The 3D scene shows the closest measured pair for the selected rotations. Compare the two miss distances and the signed displacement. Enter usable lengths to limit the pieces. **Show accepted** overlays the saved assembly. Export still uses that saved geometry.

Set **Max miss** to 0.015″ to see the example blocked, then 0.03125″ to try accepting the measured position. **Accept & pin pipe** also holds the connector. The explorer remembers the original target and reports the accepted miss across reloads. Changing the direction, limits or target reevaluates the choice. Use your own tolerance. This models nominal angles and cuts only.

![Tape fit with measured cuts and a user-entered maximum miss](reach/tape-preview.png)

## Vary all three pipe cuts

Run `npm run reach -- examples/three-cuts.json`. This keeps the rigid trap inlet, the requested XYZ and the outlet **direction** fixed. Both bends have the same nominal angle. The inlet link, connector and outlet pipe can all change. Start with an outlet pipe attached. Use `fixedExit` to hold its length or work at an outlet face instead.

The example finds 37 verified choices on a 1° grid. The separate **23.456°** probe gives 9.5″ inlet, 7.5″ connector and 9.75″ outlet cuts including insertion. At 6° the same end takes 3.5523″, 12.3353″ and 11.9709″. Change `step` (0.1–180°) or add arbitrary `probes`. To adopt a particular regular solution add `"applyHeading": 23.456, "pin": "pipe"` to that command. This repeats the solve at the requested heading and pins through the connector. An existing hold restricts the grid to the saved heading.

For incoming and outgoing unit vectors h and u, the connector direction v must make the bend angle with both. The two possible v have opposite components normal to the plane of h and u. The displacement normal to that plane picks the sign and determines the bend-center distance. Subtract that connector vector and resolve the remainder along h and u. Remove the trap offset and fitting lengths, check the three pipe domains and replay the complete pose. Lead and tail exposures are positive up to 36″ and connector exposure is 0–12″. The scan labels parallel axes and maximum-deflection tangencies separately. Grid counts exclude extra probes. An empty sample is inconclusive between headings. This is nominal geometry only.

## Slide the cuts at one heading

The `trades` array finds special headings independently of the sampling grid. Each interval is the **inlet cut including both insertions**. An open end excludes that length. The midpoint is a verified example. The two rates give the change in connector and outlet cut per inch added to the inlet.

| Run with `npm run reach --` | Heading | Inlet cut | Connector change | Outlet change |
|---|---:|---|---:|---:|
| `examples/three-parallel.json` | 23.456° | (1.5″, 18.5″) | 0 | −1 |
| `examples/three-tangent.json` | 23.456° | [5.257359…, 13.742641…] | −√2 | +1 |

For parallel ends the lateral offset fixes the connector and both end pipes share the remaining axial run. At maximum deflection the connector bisects the two axes, and its projection onto each axis in that basis is 1/(2 cos bend). The point must be in that plane. The lengths vary linearly, so intersecting the three pipe limits gives the entire interval at that heading. Numerically near-singular cases use a forward verification threshold of 1e−7″ and 1e−6°.

Add `"applyHeading": 23.456, "inletCut": 8, "pin": "lead"` to the last command in either example. A held inlet reduces the slide to one point. The explicit station is required when adopting a sliding solution. Use the full precision values from the command when testing closed endpoints.

## Try three cuts in 3D

Open `/?demo=sweep`. The three series show cut lengths in inches against trap heading. Drag **Nearest sample** to step through verified 1° choices, or type a fractional heading such as 23.456°. The dashed line tracks the heading being tested. A dot is one verified sample. Gaps need separate checks. The three cuts below the 3D view include insertion.

Select **Parallel pipes** or **Full bend**. At the example heading, change **Inlet cut** to 8″ or move its slider. Try **Pin inlet link** and **Accept & pin**. The interval then shrinks to the held length. **Use slide** takes you back to a sliding heading from the regular samples. Verify clearance and fall separately.

Each example has its own accepted geometry in this tab. **Show accepted** overlays it. Change the outlet XYZ or direction for a fresh solve. Invalid entries block acceptance. **Export accepted JSON** transfers the last accepted placement to the lab. **Reset example** clears only the active demo.

![Three cut lengths as the trap heading changes](reach/three-cuts.png)

## Find headings between samples

Run `npm run reach -- examples/three-ranges.json`. No whole-degree heading works in this example. The numerical partition finds **(23.133039382…, 23.471679451…]°**. The lower limit would leave zero exposed inlet, the upper one leaves zero connector gap, which is allowed. Replay the interior heading 23.456° with `threeCuts` and `applyHeading`. It recovers the 0.1″ connector gap, 8″ exposed inlet and 9″ exposed outlet. Use the returned witness or a fresh probe before adopting a rounded value.

Let d = h·u, b = cos(2a), c = cos(a), Z = q·(h×u), with q measured from the trap outlet height. Away from singular headings the connector center distance satisfies D² = Z²/((1−d)(d−b)). For inlet center coordinate K, set A = q·h − d(q·u) − K(1−d²). For outlet coordinate L exchange h and u and replace K by L. The respective boundary equation is A²(d−b) = c² Z²(1−d).

Substitute the tangent of half the angle relative to each semicircle center to isolate roots on [−1,1]. Test each boundary and each intervening midpoint with the unsquared forward model. Extra roots only split the partition. Adjacent verified intervals can join at a verified common endpoint. The angle wrap is split at ±180°. Parallel and tangent slides appear separately. Results are numerical, including a 1e−10″ guard against roundoff at zero exposure for regular headings. Very close roots and singular limits can be ill-conditioned. An empty result does not prove infeasibility.

## Explore a narrow range in 3D

Open `/?demo=sweep&case=narrow` or select **Between samples**. The grid finds zero fits. **Heading ranges** offers a 0.3386° interval. Press its row to preview the interior witness. Use the slider to change heading within the range, or type an exact value. Each selected angle is checked directly. Parentheses mark excluded limits. Use **Use upper** to reach the closed limit without copying a rounded angle.

When several ranges exist, each has a separate row. Changing the range keeps the previous acceptance until you accept again. A pin freezes the anchored prefix and can reduce the choices to one heading. **Use slide** is separate when a single heading allows many inlet cuts. The limits use numerical root isolation. A dot, range or slide represents nominal geometry only.

![Preview of a verified fit between whole-degree samples](reach/narrow-sweep.png)

## Fit the three pieces on hand

Run `npm run reach -- examples/three-stock.json`. This uses the same outlet as `three-cuts.json`. Three usable lengths of 9.51″, 7.51″ and 9.76″ reduce the heading range to about **[23.426937°, 23.502125°]**. No whole-degree heading remains. Using an inlet piece already cut to 9.5″ further reduces it to **23.456°**.

Both `threeRanges` and `threeCuts` accept optional `limits` keyed by `inlet`, `connector` and `outlet`. Each accepts a nonnegative `min`, `max` or both, measured in inches including insertion. Supply usable length after trim and kerf. For a pre-cut piece set min and max equal. These limits apply to the current command. Repeat them when adopting a placement. A pin or installation preserves accepted geometry in later commands.

For a direct check, replace the type with `threeCuts` and add `"probes": [23.456, 24]`. A stock rejection lists each failing bound and signed remaining margin. Negative means the piece misses the limit. To accept add `"applyHeading": 23.456, "pin": "pipe"`. A 7.3″ connector now blocks the operation by 0.2″. Regular ranges use the extra length boundaries in the heading equations. Sliding ranges intersect the affine cut changes with each supplied limit. Cut comparison tolerance is 1e−8″ for floating-point arithmetic only.

## Enter pieces on hand

Open `/?demo=sweep&case=stock`. In **Usable pieces**, the lengths include insertion. Blank removes the cap. **Exact** uses a pre-cut piece without trimming. The starting position leaves +0.01″ nominal spare on each pipe. Set the connector to 7.3″ to see a 0.2″ shortfall. Restore 7.51″, enter 9.5″ for the inlet and select **Exact**. The heading range reduces to a single fit. A pin holds the accepted geometry through that part.

Acceptance stores the three limits and geometry in this tab. A preview or an invalid change leaves the accepted job intact. JSON export carries the accepted parts and locks only. Limits on spare material stay with the example. The displayed length differences use nominal dimensions without allowance for cutting, assembly or grade.

![Three usable lengths with a small remaining heading range](reach/sweep-stock.png)

## Compare three-cut elbow families

Run `npm run reach -- examples/three-families.json`. Both pairs match this XYZ and direction. Two 22.5° elbows give a heading range around 11.17°–33.81°. Two 45° elbows give two separate ranges near 28.50°–36.88° and 49.71°–52.52°. See the returned endpoint flags for inclusion. The example connector grades at the three interior witnesses are 4.43, 11.00 and 3.11 in/ft respectively. Each outlet falls 2.51 in/ft. Positive means down and null is vertical. The trap link is level. No grade or clearance filter is applied here.

Add `"limits": {"inlet":{"max":9.55},"connector":{"max":7.55},"outlet":{"max":9.8}}` to the last command. Only the 22.5° pair returns a range, around 23.383°–23.593°. Add `"angle":22.5,"applyHeading":23.456,"pin":"first"` to accept that nominal fit. At a shared heading like 30° with limits removed, holding the trap alone permits both pairs. Pinning the first elbow fixes the family.

## Overlay the two elbow pairs

Open `/?demo=sweep&case=pairs` or choose **Compare bends**. The first view shows two paths with 30° trap heading. Both end at the requested XYZ along the same axis. The purple pair is a separate verified solution. Its cuts are listed in inlet, connector, outlet order. The connector falls 11.389 in/ft for the 45° pair and 4.912 in/ft for the 22.5° pair. The outlet falls 2.5115 in/ft for both.

Click a pair to preview it. When no verified alternate exists at the same heading the explorer tries an interior witness and shows its actual heading. **Show accepted** turns the comparison off. Entering stock caps of 9.55″, 7.55″ and 9.8″ leaves the 22.5° path near 23.456°. Accept that fit with **Pin first elbow**. The 45° button now identifies the hold. Reload and export keep the accepted pair.

![Two equal-angle families reaching one fixed outlet at the same trap heading](reach/sweep-pairs.png)

## Require a minimum fall on the two outgoing runs

Run `npm run reach -- examples/three-grade.json`. This uses an illustrative 0.25 in/ft minimum on **the connector and the outlet only**. The inlet link from the rigid trap remains level. The outlet falls about 9.30 in/ft in this example. One regular interval changes from roughly [21.2447°, 36.1722°] to [31.9625°, 36.1722°]. At 30° the connector is level. At 32° the assembly meets both requested grades.

Use `minimum` on `threeCuts`, `threeRanges` and `threeFamilies`, including when applying a choice. Omit it to disable the filter. Zero permits level or downward runs. Vertical down satisfies a finite minimum. Vertical up fails. A fixed outlet failing the test cannot be repaired by a change of heading. A connector failure can depend on the heading. Stock and installed constraints still apply.

With threshold z = −minimum / hypot(12, minimum), test the signed vertical components of the built unit vectors. To partition the connector range, include the roots of (z(1+d)−c u.z)²(1−d) = (d−b)((h×u).z)² using the same notation as the heading equations above. Test the original signed inequalities after isolating the roots. This is a geometric filter, with no code or installation determination.

## Compare geometry and fall in 3D

Open `/?demo=sweep&case=grade` or choose **Check fall**. The level connector at 30° fails the example minimum of 0.25 in/ft. Clear the minimum to see the unrestricted geometry. A value of zero still excludes uphill segments. Restore 0.25 and try 32°. The connector now falls 0.255 in/ft. The outlet stays at 9.2952 in/ft.

A minimum of 10 in/ft rejects that fixed outlet direction regardless of the chosen heading. Changing a filter does not modify the accepted assembly. Accepting a placement stores the minimum in this tab. JSON exports contain the accepted parts and locks. The level trap link is outside the two-run test. This does not verify clearance or code compliance.

![A 32 degree heading with both outgoing grades verified](reach/sweep-grade.png)

## Solve a copy of a saved job

In the main lab, use a rigid trap, a link to the first bend, a connector, and an outlet pipe. **Remember end** stores an outlet point and direction. Place or pin the parts you want to keep, then **Save**. Choose **Examples → Solve a copy of the saved job** or open `/?demo=sweep&case=job` on the same origin. The copy reads the last save, so save any edits you want to include first.

The copy proposes a fit to the remembered outlet if present. **Use accepted end** restores the target to the accepted geometry. **Use remembered outlet** retries the original destination. The preview cannot change an installed or pinned prefix. If the lab save changes in another tab, acceptance pauses. **Refresh copy** replaces this tab's progress only after confirmation and only when all held records agree. A fresh tab starts from the latest lab save.

To return a fit, use **Export accepted JSON**. In the lab choose **Open**, select that file, and check the result before **Save**. The import checks the current locks. The explorer never writes the lab job. It keeps the remembered outlet, while the limits and preview target stay in this tab.

![Separate copy with an installed trap and a remembered outlet](reach/sweep-job.png)

## See what would move before accepting

Open **What changes?** above the accept button in any three-cut preview. Compare the agreed placement with the proposed one. The six rows follow the pipe from trap to outlet. Each lists movement at the inlet and outlet datum in inches and the larger axis change. For straight pipes the datums are the cut ends inside the sockets or at the open outlet. For fittings they are face centers. A longer or shorter cut is measured relative to the accepted pipe, separate from the usable stock constraints.

Run `npm run reach -- examples/placement-diff.json`. The trap is pinned at 30°. The 22.5° proposal changes both bends and requires a connector 5.2356″ longer. The report does not apply anything. A pin or installation on a downstream part holds the upstream prefix. Identical cut lengths can still require the pipe to move. This comparison does not establish whether an old piece can be reused.

![Part comparison before acceptance](reach/sweep-changes.png)

## Closest free outlet with a fixed connector

Run `npm run reach -- examples/nearest-outlet.json`. Keep the pose through the connector, swivel the second bend and choose a physical outlet cut from 2″ to 10″. With ¼″/ft minimum fall on the connector and outlet, the closest tip to (22, 2, −4) is 0.11282″ away at 26.56750° and a cut of 4.93683″. The signed delta is tip minus request. The returned axis is a consequence of the fit. A fixed mating direction requires the fixed-axis tools instead.

The read-only command takes a three-component point in inches or `"saved"` for just the remembered point. Both cut bounds are required, above ¾″ and at most 36¾″, including one socket. Equal bounds mean a pre-cut outlet. Omit `minimumFall` to allow both rising and falling outlets. A held bend fixes its turn, a held pipe also fixes its cut. An incompatible hold or grade has no candidate. For tied rolls the report gives one representative, preferring the current turn when possible.

The tip moves on a section of a cone. Let **q** be the requested point relative to the last elbow center, **u** the unit outlet direction, and L the bend leg plus cut minus insertion. Squared miss is |**q**|² + L² − 2L(**q**·**u**). Every allowed L is positive. Thus maximize the sinusoid **q**·**u** over the allowed roll intervals first, then clamp that projection to the allowed L range. Only the sinusoid peak and interval endpoints are needed. Nominal geometry only. No collision, code or installation check.

## Finish a pinned connector in 3D

Open `/?demo=cone` or **Examples → Finish a pinned connector**. The orange connector stays fixed. Green lines outline where the outlet tip can go. Rotate the 3D view or switch to Front and Top. Use equal cut bounds for a single arc. The lines illustrate the surface, while an analytic calculation finds the closest tip. The target marker is omitted for points 40″ or farther from the origin. Read the signed error and axis for the numerical result.

1. Try **Use accepted end** to see whether the accepted placement meets the current grade. Clear Fall to allow a level outlet.
2. Reset the example. The initial 0.11282″ miss is outside the zero allowance. **Allow ⅛″** admits the position. Inspect **What changes?** and the new direction. A socket at a fixed direction needs a different check.
3. Choose **Pin second elbow** and **Accept end**. Reach shrinks to a line. Pin the outlet pipe too and one point remains. Change Max cut to 3″ to see the stock conflict. Only accepted states persist on reload. **Export accepted JSON** leaves the lab save alone.

![Pinned connector with outlet reach](reach/outlet-cone.png)

## All final rolls within a tip allowance

Run `npm run reach -- examples/cone-window.json`. For the pinned connector, a ⅛″ radius around (22, 2, −4) allows a final roll of 25.883879° to 27.251120°. At 27°, the physical cut interval is 4.895056″ to 4.978427″. The example tests 4 15/16″. Omit `turn` and `cut` for intervals alone. With only `turn`, the report selects the nearest cut at that turn. Optionally set both `axis` (a nonzero outgoing vector) and `degrees` (0 to 180). Using `"point": "saved"` reads only the stored position. Dial intervals include endpoints and split at ±180°. The two dial readings there describe one physical orientation.

For a radius R around displacement **q**, the allowed projected length at distance L from the bend center is at least (L² + |**q**|² − R²)/(2L). Its minimum occurs at √max(0, |**q**|² − R²) clamped to the stock bounds in center-to-end units. Any angle that works at some length also works at this length, returned as `commonCut` after deducting the bend takeoff. This establishes angle coverage. It does not narrow every solution to one cut. Intersect the circle at that length with the ball, then intersect with the allowed direction, fall and locks. At a selected angle, intersect its ray with the ball to recover the actual cut interval. The code checks both limits and the chosen point by forward placement. Tests separately walk the socket stops with global rotations.

## Choose a different cut in the cone

In `/?demo=cone`, click **Allow ⅛″**. Under **Other fits**, enter 27 for the roll. Try the two buttons on either side of the cut slider. Each uses the unrounded boundary. Then enter 4.9375 for the outlet cut. The tip misses by 0.11785″. **Use closest** returns to 0.11282″. A change to the roll picks the nearest allowed cut at that roll. A change to the target, grade, stock or tolerance starts the choice again.

Choosing **Pin second elbow** and **Accept end** keeps the selected roll on reload. An unpinned cut can still change. A missing arc means no allowed selection under the current settings. The example starts in point-only mode. Enable **Match outlet direction** to add an angular allowance.

![Conditional cut selection](reach/cone-picker.png)

## Replay a preview without changing the lab

After selecting an end, choose a pin or **No new pin** and click **Download proposal** before accepting. Run `npm run reach -- reach-proposal.json` from the project with the downloaded file at that path. The JSON contains the accepted starting job and one `placeOutlet` command. The CLI checks that specific turn and cut against the starting pose, holds, stock, target and allowances. It prints the resulting job. The download and command leave the saved lab job alone. To compare results, click **Accept end** in the same preview and then **Export accepted JSON**.

For a self-contained example run `npm run reach -- examples/place-outlet.json`. It sets up the assembly, pins the connector and places the 27° alternative with a 4.9375″ physical cut (4.1875″ exposed). Only the second elbow gets a new pin. The command also accepts the optional axis and degrees from `coneWindows`. It cannot record installation or unlock pieces. For a changed job, solve against its current state before accepting any proposal.

## Inspect a proposed outlet before accepting

Reset the cone example, then use **Open proposal** with `examples/outlet-proposal.json`. This file contains the example's starting job and one proposed placement. You can also download a proposal, move the target to explore something else and reopen the file. Check the requested pin, allowance, cuts and direction in the preview. **Export accepted JSON** still returns the earlier placement. Only **Accept end** changes the tab's accepted state.

A file from a different starting pose, lock set or remembered goal is rejected. Try opening the same proposal again after accepting its new pin. The importer only previews one checked placement. A list of edits, a reset or a command to record installation cannot be replayed here. Later reads and edits take priority over a slow file read. This is local data exchange. Check the proposed allowances yourself before accepting.

![Preview of a proposed roll and cut](reach/proposal.png)

## Finish the last bend of a saved job

Save a rigid trap, both bends and an outlet pipe in the lab. Select **Examples → Finish a saved outlet** or open `/?demo=cone&case=job`. This takes a copy in a separate tab. It holds the geometry through the connector for this calculation, even when those parts have no pin. It honors every actual pin and installation. An installed last bend leaves just the cut. An installed outlet allows only a check of its existing endpoint.

The tab starts with the remembered XYZ and outgoing flow direction. Without a remembered end it uses the current tip and axis. The starting position and angular allowances are zero. Fall starts off. Inspect the stock limits before choosing a fit. The starting maximum cut allows up to six more inches than the present piece within the 36¾″ limit. Both stock bounds include the ¾″ socket. **Use accepted end** copies the accepted XYZ and axis into the controls. **Use current axis** changes only the target direction. **Use remembered end** restores the original goal and turns on the direction requirement. Clearing **Match outlet direction** explicitly removes that constraint.

For a target axis within angle θ, the corresponding unit vectors are within chord length 2 sin(θ/2). Intersect this circle window with the allowed grade and holds, then minimize positional miss over the surviving turns. Changing only the axis can remove a position match. The tip display shows the actual angle error. The cone outlines permitted directions and stock before clipping to the position allowance. **Other fits** lists the turns and cuts inside that allowance.

Open or download a proposal to exchange an exact choice with the CLI. A directional proposal restores its own axis and angle limit for inspection. Accepting a fit in this tab keeps the original remembered target. **Export accepted JSON** and open that file in the lab. Check the placement before saving. If the lab save has changed, this copy can still export the accepted state but cannot accept or issue a new proposal. Use **Open fresh copy** to start from the latest lab job.

For an independent check of the 22.5° pair, run `npm run reach -- examples/outlet-direction.json`. Its starting job has an installed connector. The remembered end comes from a 60° turn and 5.75″ cut. The command selects 61° with the same cut. This moves the tip by about 0.04174″ and changes the direction 0.38268°. Both fit the entered ⅛″ and 1° limits. The CLI pins the last bend in the returned job. These allowances illustrate the geometry only.

![A direction-limited fit using a copy of a saved 22.5° assembly](reach/cone-job.png)

## Separate position and direction shortfalls

Run `npm run reach -- examples/outlet-shortfall.json`. In the 22.5° saved-job example above, choose **Use current axis** before accepting any change. Set the angle allowance to 1° and position allowance to ⅛″. The requested axis is now horizontal along X. Open the two comparisons under **Why it misses**.

| Keep this limit | Best possible other error | Excess |
| --- | ---: | ---: |
| Position within ⅛″ | 21.04431° | 20.04431° |
| Direction within 1° | 2.25758″ | 2.13258″ |

Each row holds the original stock bounds, existing locks, prefix and any specified minimum fall. With direction held, the closest permitted position comes from the constrained projection. With position held, solve all position-compatible turns, then maximize alignment with the desired axis over those intervals. If several rolls tie, prefer the smaller tip error. An unavailable row means its own preserved constraint cannot be satisfied by the remaining pieces.

The comparisons explain the conflict. Neither preview can be accepted or downloaded as a placement. **Exit comparison** restores the original view. **Use remembered end** restores the original target in the saved-job example.

![Comparison of shortfalls on the installed connector](reach/shortfalls.png)

## When changing just one cut cannot work

Run `npm run reach -- examples/two-cuts.json`. Here only the first elbow is installed. The old connector is cut to 2.5″ and the outlet to 2.75″. Keeping the former misses by at least 0.76537″. Keeping the latter misses by at least 1.14805″. With both adjustable, a 4.5″ connector, 5.75″ outlet and 60° last turn recover the target. The command also inspects an alternative at 61°.

- Use `minConnector` and `maxConnector` for physical connector lengths including both insertions. Use `minCut` and `maxCut` for the outlet including one insertion.
- The roll interval at 1° and ⅛″ allowances is 57.38668° to 62.61332°. The common pair (4.50789″, 5.74146″) is one witness throughout that range.
- At 61° the connector interval is 4.19299″ to 4.80877″. Choosing 4.5″ leaves 5.63204″ to 5.86768″ for the outlet. Choosing a different connector changes those bounds. They cannot be mixed independently. The command recomputes the limits when you change `turn` or `connector`. The optional `outlet` must be within the resulting interval.
- Use `nearest` to compare the two one-cut options against changing both. A hold or a pre-cut range can reduce either variable to one length. The command keeps the prefix and returns geometry only. It leaves the input state unchanged.

**Why this covers every roll.** Let D be bend-center spacing, L the distance from the second center to the tip, **v** the connector direction, **u** the outlet direction, **q** the requested displacement from the first center and c the bend cosine. The dot product **u**·**v** stays at c. The roll maximizing **q**·**u** minimizes the miss for every positive D and L. At the best roll, minimize |**q** − D**v** − L**u**|² over the rectangle of lengths by testing the interior optimum and the closest point on each edge.

For coverage at radius R, the required **q**·**u** is Dc + (|**q** − D**v**|² + L² − R²)/(2L). The easiest D at each L is **q**·**v** − Lc clamped to the connector bounds. This leaves two fixed-D pieces and one interior piece. Check both joins, both stock limits and each stationary length. At the minimizing pair, intersect its outlet circle with the ball and the permitted grade, direction and locks. At a selected roll, the ball intersects the cut plane in an ellipse or a limiting point. Project its stock-clipped section onto D, then intersect the chosen outlet ray with the ball. Each proposed endpoint is checked by forward placement.

## Pin one cut and finish the other

Open `/?demo=cone&case=two` or **Examples → Fit two cuts together**. The first elbow is already installed. The two length sliders work together. Changing the turn resets both lengths to their nearest fit. Changing just the connector recomputes the outlet interval. The green guide shows the section at the selected connector length. Each endpoint button uses the unrounded limit.

1. Under **Other fits** choose a 61° roll, 4.5″ connector and 5.75″ outlet. The tip misses by 0.04174″ and the axis by 0.38268°. Both fit this example's limits.
2. Inspect **What changes?** and select **Pin connector**. **Download proposal** records the selection before acceptance. `npm run reach -- examples/place-two.json` reproduces the same placement. Reopening the downloaded proposal checks it against the accepted job.
3. Choose **Accept end**, then reload. The connector remains at 4.5″. Set **Allow angle** to 0°. The solver changes the last bend back to 60° to meet the same target direction. The installed first elbow and the connector stay put. Select **Pin second elbow** to keep that turn.
4. In a saved job with a free connector, enable **Adjust connector cut too**. The accepted prefix through the first bend is the reference for that calculation. Pinning the connector returns the controls to the last bend and outlet. If the connector is already pinned or installed, the option is hidden.

![A 61° turn with two chosen cuts](reach/two-cuts.png)

## Choose two tape marks together

Open `/?demo=cone&case=marks` or run `npm run reach -- examples/two-marks.json`. With the first bend installed, the continuous solution calls for a 4.528″ connector and a 5.777″ outlet. Both originally round down on a 1/16″ tape. Together, those roundings miss by 0.05394″, outside the example's 0.0345″ allowance. Exactly two pairs fit.

| Connector cut | Outlet cut |
| --- | --- |
| 4 1/2″ | 5 13/16″ |
| 4 9/16″ | 5 3/4″ |

**Best pair** previews the second row at 0.01407″ miss. Select 4 1/2″ for the connector to see the matching outlet mark, then press **Preview pair**. Inspect the result before choosing a pin. The number of pairs counts distinct cut lengths at a permissible nominal turn. It does not count every rotation. No saw or joint-setting error is assumed.

The optimal turn from the continuous calculation also minimizes miss for every mark pair. At that turn, the closest point on each outlet line gives its preferred cut. Intersect the line with the tip allowance, count the integer sixteenths inside it and check the endpoints by forward placement. A pinned piece off the tape grid stays in place. A zero count does not rule out a continuous fit.

![Two choices at nominal tape marks](reach/two-marks.png)

## Check both saw cuts and the last roll together

In `/?demo=cone&case=marks`, click **Best pair** and then **Require full error range**. Enter independent symmetric limits for the two cuts (inches) and the last turn (degrees). Run `npm run reach -- examples/two-error.json` to inspect the same setting numerically.

At the illustrative ±0.01″ on each cut and ±0.25° on the roll, the 4 9/16″ and 5 3/4″ pair has a worst positional miss of 0.031321″. The other pair reaches 0.031489″. Both are below 0.0345″ in this model. The tape chooser lists nominal fits. The extra check applies to the specific setting in the preview. Increasing the roll error to 1° blocks acceptance and proposal download at the first pair. A guarded proposal carries its error limits into CLI replay and file preview. The accepted assembly stores nominal dimensions. A later calculation with a pinned part treats its geometry as fixed.

For a fixed turn, squared distance is convex in the two lengths. Its maximum over the cut rectangle is attained at a corner. At each of four corners it suffices to inspect the roll endpoints and the interior minimum of the axis projection onto the target displacement. The worst direction and shallowest fall may occur at other turns, so each gets its own check. Stock must contain the entire length range. These are geometric bounds for the entered errors. They do not account for fitting variation, partial insertion or movement of the fixed prefix.

![Worst misses across both cuts and the roll](reach/two-errors.png)

## Find the best pair across the full error range

At `/?demo=cone&case=marks`, set **Max link** to 4.5625″. Select **Best pair** and enable **Require full error range**. With the illustrative ±0.01″ on both cuts and ±0.25° on the last turn, the nominal best connector has no stock to spare. Choose **Preview best covered pair**. The 4½″ link and 5 13/16″ outlet at 60° leave a worst miss of 0.031489″ within the 0.0345″ allowance. Only **Accept end** changes the example. Try ±1° instead and inspect the smallest worst miss among the remaining marks.

Run `node_modules/.bin/vite-node scripts/reach.ts examples/two-guarded-marks.json`. The count covers all 1/16″ pairs in range. For a roll center at circular distance d from peak projection, the worst separation is min(180°, d + roll error). Choose the nearest allowed center after shrinking the physical direction and fall arcs. Every length pair shares this choice because the connector projection onto the outlet axis is constant. Check both connector extremes and the farther outlet extreme at each. Replay the best setting with the full error test. A zero count applies only to this tape grid and these bounds.

![Alternative with room for saw error](reach/two-guarded-marks.png)

## Carry the check past the connector pin

From the covered 4½″ link above, select **Pin connector**, then **Accept end**. Reload. The link length stays fixed and its ± field now describes uncertainty in that measurement. Use zero if you intend to treat it as exact. Change the target and use **Preview covered outlet**. Only the roll and the outlet cut can change. Stock limits still apply to both actual pieces. Pinning the last bend ends this check, which requires a free roll.

Run `node_modules/.bin/vite-node scripts/reach.ts examples/held-check.json` for a two-stage replay. The second target moves ¼″ along the original axis. The outlet cut grows from 5 13/16″ to 6 1/16″. The connector does not change. A checked `placeOutlet` command binds its `held` object to the accepted connector cut, stock bounds and errors. A read-only `heldMarks` query takes the same inputs as `twoGuardedMarks` and counts only outlet marks. An installed length between marks stays between marks. Export the proposal to retain the check. A job JSON stores the accepted geometry and locks.

![Last cut preview with the connector pinned](reach/held-check.png)

## Roll without changing either cut

Enable **Require full error range**. Below the check, try the two roll boundaries or **Nearest to accepted**. These buttons leave both preview lengths as chosen. The regular roll slider above still refits the lengths. The example in `examples/kept-turns.json` asks for 64° at the second target, holding 4½″ and 6 1/16″. The available centers are 59.847967° through 60.152033° and the upper boundary is nearest. The buttons use the full values.

The `keptTurns` command intersects the physical turn range for direction and grade with the position ranges at all four saw extremes. For a fixed roll, every intermediate endpoint lies in their convex hull. Eroding the resulting arcs by the specified ± roll error gives the allowed settings, with −180° and +180° representing the same point. An empty answer concerns these lengths and limits only.

![Last roll with both cuts unchanged](reach/kept-turns.png)

## Pin and move in three clicks

Open the walkthrough at `/?demo=pin` or choose **Pin a pipe and move the target** from **Examples**. This uses the 22.5° pair with a rigid trap and an installed first elbow. Choose **B**, **Accept & pin connector**, then **+¼″**. The 4½″ connector stays orange. The preview changes the 5 13/16″ outlet to 6 1/16″. Try one 1/32″ step and see why the new target misses on this tape grid. **Discard preview** returns to the original target. Only accepting changes the assembly.

Choose **+¼″** again, then **Accept outlet**. Download both steps and run `node_modules/.bin/vite-node scripts/reach.ts reach-two-steps.json`. The result matches **Export job**. **Try another move** returns to the connector pin. This example stores accepted decisions only in this tab. An independent check of 126 outlet marks per position found 95 covered positions among 225 sampled stops between −3″ and +4″. This count describes those sample stops.

![Choose two cuts in the walkthrough](reach/pin-start.png)

![Retarget a pinned assembly](reach/pin-move.png)

## Find gaps between target positions

In `/?demo=pin`, choose **B**, pin it and press **+** once. The 1/32″ target move falls in a gap. The strip magnifies a quarter inch around the requested move. Teal means at least one 1/16″ outlet mark covers this point. **Preview target** changes the requested location to +0.019856648″, a move back by 0.011393352″. It does not change the accepted job. This boundary uses the full miss allowance. Only move a real target if the location is adjustable.

Run `node_modules/.bin/vite-node scripts/reach.ts examples/pin-travel.json`. The 95 closed bands cover 2.169769″ in the 7″ demonstration. The calculation is continuous along a line parallel to the maximum-projection exit, staying on one side of the connector axis. Every point on this line has the same best roll center and limiting actual roll. Each outlet mark gives the intersection of four line–ball intervals from the saw extremes. The result includes the merged union and a verified command at the nearest covered position. Other directions and lines crossing the axis are outside this model.

![One thirty-second of an inch falls between two covered positions](reach/pin-travel.png)

## Keep the requested target with a finer cut

In `/?demo=pin`, choose B, pin it and move forward one step (+1/32″). **Keep target** previews a 5.84375″ outlet at that exact goal. This is a 5 27/32″ cut. The covered nominal lengths are approximately 5.823900″ through 5.846989″. **Preview target** instead proposes a different location using sixteenth-inch marks. These are separate choices. Check whether the field cut and location can meet the assumed precision. The example's 1/16″ travel chart remains a comparison even while previewing finer cuts.

Run `node_modules/.bin/vite-node scripts/reach.ts examples/held-cuts.json`. The solver chooses the best roll for the worst deviation, projects the target onto the outlet line at both connector extremes, intersects with stock and removes the saw allowance at each end. It replays the midpoint and the coarsest fitting subdivision among 16, 32, 64 and 128 per inch. With no mark, the midpoint is continuous only. Of the example's 225 stops, 95 have a 1/16″ mark, 95 more a 1/32″ mark, one more a 1/64″ mark and 34 have no cut under these bounds.

![Keep the exact target and preview a more precise cut](reach/held-cuts.png)

## Compare alternatives on a phone

On a portrait phone the controls scroll below the 3D assembly. Try the **+** step after pinning B. Use **Move target** to preview the nearest covered location or **Keep target** to try a finer cut. **Return to request** restores the exact location from before the adjustment. The travel strip always refers to 1/16″ marks. A different choice can remain valid in a gap on that strip.

![Compare a finer cut while keeping the 3D model in view](reach/pin-phone.png)

## Inspect the buried ends

Use **Inspect cuts** over the 3D assembly at `/?demo=pin`. Select **Connector**, choose B and pin it. The amber ends each go ¾″ into the two sockets. Teal shows the 3″ between the faces, giving a 4½″ cut. Select **Outlet** and try +¼″. Only one end is inserted. The 5 5/16″ visible portion needs a 6 1/16″ cut. Choose **Inspect cuts** again for the normal view.

Expand **Dimensions and limits** for cut endpoint coordinates in inches in the assembly frame. Measurements assume full socket engagement using the nominal catalog dimensions above. The ghosted exteriors are schematic. The inspection changes neither the part nor its pin.

![Stop-to-stop connector inside the two sockets](reach/pin-insertion.png)

## See inside a pipe in the main lab

Choose **Pick part** and select **Connector** on the **See inside** row. Set the gap to zero before inspecting to see both insertions meet. The cut is still 1½″. The initial side view looks perpendicular to the pipe and centers the cut. Drag to orbit, use **Side view** to square it up again, or **Whole assembly** to return to ordinary part selection. **Done** ends selection.

**Try rolled** also provides open inlet and outlet pieces. Inspect a preview to see its cut endpoints before deciding whether to apply and pin it. Selection does not save, place or change a lock. Blue and purple comparison traces are suppressed during the close-up. Dimensions use full insertion with schematic exteriors.

![A buried cut with no exposed length](reach/zero-inside.png)

## Preview finer cuts in a saved copy

In the lab, save a trap job with a pinned or installed connector, free final bend and outlet pipe. Choose **Examples → Finish a saved outlet**. Set your target, length and position limits and enable **Require full error range**. Enter independent ± bounds, including any uncertainty in the held connector. The panel gives the covered cut interval even if no 1/16″ mark works. A compatible finer mark and the continuous midpoint can be previewed at the fixed target. Numbers are rounded for display. The command uses the selected value at full precision.

For the 4½″ example, a 5.84375″ cut on 1/32″ marks and the continuous midpoint near 5.835445″ both work. Keeping a 4.503″ connector and limiting stock to 5.823″–5.843″ with ±0.01″ outlet error leaves only 5.833″. No 1/128″ mark lies there. Consider field precision before using such a narrow option. Download the proposal to replay its limits. The source lab job stays unchanged.

![Finer cut preview against a saved assembly](reach/saved-fine.png)

## Compatible cut lengths under full errors

Run `node_modules/.bin/vite-node scripts/reach.ts examples/covered-lengths.json`. With a 0.029″ tip limit, both saw cuts ±0.01″ and final roll ±0.25°, no 1/16″ tape pair works. The connector can be approximately 4.480357″–4.575754″. Pick 4.53″ and the corresponding outlet range is approximately 5.767519″–5.782555″. Each connector has its own interval. The read-only result includes placement commands for the two ends, the middle and the requested slice.

For every cut pair the same roll center maximizes the worst projection over the allowed roll errors. In the plane of the connector and limiting outlet axes, a target ball cuts a disk. Translate it by the four signed saw deviations. Full coverage requires membership in all four disks and the stock rectangle transformed into that plane. Convexity makes the connector projection a single interval. Its endpoints can occur at stock limits, disk tangencies, disk–stock crossings or disk–disk crossings. For each candidate, intersect all four outlet intervals and discard empty slices. Returned midpoint witnesses are checked again in the forward model and by placement replay. Numerical boundary tolerances are in the solver and are far smaller than nominal part tolerances. This only covers the fixed first bend with these free cuts.

## Choose a continuous pair

Open `/?demo=cone&case=marks`, change the position allowance to 0.029″ and enable **Require full error range**. The 1/16″ pair count drops to zero. **Continuous cut pairs** shows the narrow band that remains. The horizontal coordinate is the connector cut. The vertical coordinate is the outlet cut. Drag the connector slider to see how much the outlet must change. The second slider runs between the limits at that connector. Tap the plot to choose a nearby allowed pair.

The plot outlines 81 sections. Each new selection recomputes the limits at that connector, without relying on the drawing. **Preview pair in 3D** replays the pair and its error limits before showing it. Apply and pin separately. A single possible length disables that slider. The displayed digits describe model precision only.

![Continuous cut choices below the sixteenth-inch grid](reach/covered-chart.png)

## Try the coarsest usable pair

Under the chart, **Preview 4 17/32″ + 5 25/32″** sets both cuts and the last roll. The first number belongs to the connector. In the example above, the 1/32″ grid and 1/64″ grid both contain just that one pair. A 1/128″ grid contains thirteen. Counts include all coarser marks. The worst tip miss for the 1/32″ choice is about 0.0289415″, leaving only 0.0000585″ of modeled margin. Field accuracy matters.

The CLI result for `examples/covered-lengths.json` includes `tape.totals` and `tape.choice.witness.cmd`. On the coarsest successful grid the solver prefers a pair that keeps at least one cut on a 1/16″ mark, then minimizes worst tip miss. It counts integer outlet marks in each connector slice. The largest of the four squared error distances is convex in outlet length, so adjacent tick comparisons locate a minimum without testing every pair. A nonempty region with no choice still admits continuous lengths.

## Move across the outlet axis

Run `node_modules/.bin/vite-node scripts/reach.ts examples/side-map.json`. The first command pins the 4½″ connector. The second maps target points in a plane through the requested end, perpendicular to its requested direction. Positive horizontal is world up crossed with that direction. For a vertical direction use world Y in place of world up. Positive map up is the direction crossed with horizontal. All axes are normalized.

The example samples 41 × 41 points spaced 0.005″ apart. Of those, 275 can keep the 5 13/16″ outlet by adjusting the last roll. Another 157 admit a finer mark and 31 need a continuous cut between the tested marks. The other 1,218 miss under the specified limits. The separate [0.021, −0.011] inch probe keeps the outlet and selects about 60.503°. Replay the returned `selected.choice.cmd` after the original pin command. Samples make no claim about intervening points. The plane is a target reference only. The solver does not test wall clearance.

## Move sideways in 3D

In `/?demo=pin`, choose B and **Accept & pin connector**. Choose **Move sideways instead**. Tap a sample or type offsets within ±0.1″. The map axes lie in a plane perpendicular to the requested direction. All colors show individual samples, with 0.005″ between neighbors. Use the numeric fields between samples.

- **Roll only** chooses +0.021″ across and −0.011″ up. The connector stays at 4½″. The 5 13/16″ outlet can stay too. The last roll changes to about 60.503°.
- **New cut** shows the replacement length and its allowable range at +0.05″ and −0.09″.
- **Try a miss** keeps the pinned assembly visible and disables acceptance.

The goal marker is enlarged. Judge small offsets by the map and miss readout. **Discard preview** returns to the original target. Accepting a move saves it in this tab. **Download both steps** records the pin and the selected end placement for CLI replay.

![Sideways moves under a connector pin](reach/side-map.png)

## Combine depth and sideways movement

In **Pin a pipe** after accepting B, try +¼″ and then **Move sideways instead**. The map opens at that depth. Choose **Offset A** or enter +0.021″ across and −0.011″ up. The center of the plane is now ¼″ along the original unit direction. Blue marks a 1/16″ replacement, green reuses the accepted outlet. At this offset the solver finds a 6 1/16″ outlet and a last roll near 60.484°.

Change depth to zero and the existing 5 13/16″ outlet works again. At +1/32″, a 5 27/32″ piece works. At +4″ every displayed sample misses with the example stock and error limits. The target direction and connector stay fixed. Accepted steps replay the full XYZ target. **Discard preview** clears all three offsets.

![The shifted map and two held parts](reach/side-depth.png)

## Choose one connector for two possible ends

Run `node_modules/.bin/vite-node scripts/reach.ts examples/shared-connector.json`. End A permits connector cuts from about 4.460459″ to 4.595651″. End B permits 4.534792″ to 4.665339″. In this example the connector stock limit is 10″, higher than the pin walkthrough's 4 9/16″.

A 4½″ connector works at A but blocks B. The common interval contains 4 9/16″. The first placement uses a 5¾″ outlet at 60° and pins the connector. The second uses 7 1/32″ at 43° and keeps that pin. Save `plan.replay` as JSON and pass it to the same CLI. Only the last bend and outlet change on the second step.

The computation intersects continuous connector projections for the same installed first bend. It prefers the mark nearest the overlap center on the coarsest usable 1/16″ to 1/128″ grid, falling back to the midpoint. Outlet cuts follow the same rule independently. Already pinned or installed connectors are checked at their exact accepted length. Each pose covers both cut errors and final roll uncertainty. These are alternative dry layouts. There is no claim of an unobstructed motion between them.

## Preview both options before pinning

Open `/?demo=shared` or **Examples → One cut, two targets**. The orange line marks the chosen connector across all three ranges. Select B to see it solid alongside the purple A. With **4½″ · A only**, B is outside the covered range and the solid pipe stays at A. Try accepting A with this short connector. Even after reload the pin blocks B and the steps download contains only A.

Choose **Start over** to reset this example. With **4 9/16″ · Both**, accept A, inspect B and accept B. The orange connector stays put while the last elbow and outlet change. Download both placements and replay them with `node_modules/.bin/vite-node scripts/reach.ts shared-placements.json`. The result matches the exported job. Each preview shares the original installed first bend. The separate example leaves the lab and pin walkthrough alone.

![Two possible ends on one cut](reach/shared-options.png)

## Keep both pieces and roll only

Run `node_modules/.bin/vite-node scripts/reach.ts examples/shared-pieces.json`. This changes the second target compared with the shared connector example. Keeping only the connector permits about 4.512413″–4.595651″. Keeping both pieces narrows that to about 4.548519″–4.559576″. Add `"connector": 4.55` to the final command to ask about a specific connector. Without that field the example picks 4.5546875″.

At that cut the common outlet interval is about 5.762647″–5.762826″, less than 0.0002″ wide. This is a mathematical result with assumed uncertainties. Do not expect to transfer that resolution to the field. Both dry placements in `plan.replay` have the same lengths and differ by a 17° roll. Changing the command type in `examples/shared-connector.json` to `sharedPieces` shows a case that needs a replacement outlet.

Different rolls change the plane of each assembly. The included angle stays fixed, so both projections use the same length coordinates. Overlay the two sets of four disks there. To intersect disks with different radii, the distance from the first center to the common chord along the center line is (d² + r₁² − r₂²)/(2d). Test candidate boundaries against all disks and stock before computing a common outlet slice. With a held connector, intersect the two outlet intervals at that fixed length instead.

## See the last roll change with both pieces kept

At `/?demo=shared`, choose **Roll only** under **Second target**. A and B show their connector ranges with separate outlet cuts allowed. **Pair** narrows the answer to connectors that permit the same outlet too. Here a 4 9/16″ connector and a 5¾″ outlet serve both ends. Select A or B to swap the solid and purple layouts. Accept A, then B. The last elbow turns from 60° to 43°. The installed first bend, pin and both cuts stay the same.

Choose **Start over → Tight fit**. The B target is 0.03″ farther along the connector direction, with the same requested axis as the roll-only case. Check the selected connector and the width of its outlet range. No mark through 1/128″ lies in that outlet interval. The app reports this narrow numerical result separately. The target selector locks once A is pinned.

![Only the last roll changes](reach/shared-roll.png)

## Look across all shared tape pairs

Run `node_modules/.bin/vite-node scripts/reach.ts examples/paired-target-marks.json`. Choosing the connector first gives 4½″, with a possible outlet range of about 5.792632″–5.793733″. That row misses every tested tape mark. Counting across all rows instead gives 0, 0, 2 and 4 pairs on the 1/16″, 1/32″, 1/64″ and 1/128″ grids. The chosen 4 35/64″ connector serves both ends with a 5¾″ outlet.

The original continuous plan remains under `plan`. Use `tape.choice.witness.replay` for the tape pair. With a specified connector or a held one, counts refer to outlet marks at that exact connector only. A free pair uses the larger of the two worst squared misses for ranking after preferring one cut on sixteenths. This maximum remains convex along each connector row. Each placement is checked against its own target and limits.

## Slide the second target

At `/?demo=shared` choose **Move B**. This shifts the requested point along the connector without changing the requested axis. The controls move in thousandths of an inch to make narrow numerical differences visible. The range spans −0.045″ to +0.060″ relative to the roll-only target.

| Stop | Shift | What can stay |
| --- | ---: | --- |
| Easy | 0″ | Both pieces at 1/16″ marks |
| Finer | −0.016″ | Both at 1/64″, with a 4 35/64″ connector and 5¾″ outlet |
| Tight | +0.030″ | Both if lengths between tested marks are allowed |
| Replace | +0.050″ | Same connector, different outlet |

Across the 106 displayed stops, 43 have paired marks, nine require continuous lengths and 54 require different outlets. Each stop is evaluated independently. Changing the target is a preview until accepting A, which fixes the target choice for the second placement. **Start over** restarts this example. Actual work precision and access are separate checks.

![Moving B to a finer pair](reach/move-b.png)

## How far can B move on paired marks?

Run `node_modules/.bin/vite-node scripts/reach.ts examples/shared-travel.json`. The request is +0.030″, measured along the connector direction from the roll-only B. None of the four grids reaches that request using the same cuts at both targets. Each nearest option carries the signed adjustment and a replay for its own adjusted B. Nothing moves until that alternative is chosen.

| Grid | A pairs tested | Pairs covering some B | Merged shift interval in inches |
| --- | ---: | ---: | --- |
| 1/16″ | 2 | 2 | −0.000919 to +0.025924 |
| 1/32″ | 3 | 3 | −0.000919 to +0.025924 |
| 1/64″ | 13 | 12 | −0.016544 to +0.025924 |
| 1/128″ | 42 | 36 | −0.016646 to +0.026030 |

Translating B along the connector adds the same projection to each candidate outlet direction, leaving the best roll unchanged. At that limiting direction, intersect the distance ball with the translation line for both extreme outlet lengths. Shrink each interval for connector uncertainty, clip it to the travel bounds, then merge overlaps across all pairs. Each location can have a different witness. If a grid reaches the 50,000-pair limit with rows remaining, `complete` is false and its union and nearest witness refer only to tested pairs.

## Pick a boundary between stops

At `/?demo=shared`, select **Move B → Tight → Travel on tape marks**. The orange line marks the requested B shift of +0.030″. Bars show the covered offsets for each common grid over the same travel scale. The values on the right are signed adjustments. Choose 1/16″ for a preview at +0.025924153″, or 1/128″ at +0.026030166″. The slider remains on the request. **Return to request** restores the original continuous-only comparison.

Accepting A pins the selected connector and saves the adjusted B choice in this example. After reload the app recomputes the same boundary from the original request and the grid denominator. The command export includes the full adjusted XYZ position. This precise offset is for numerical comparison. Do not assume this accuracy in the field.

![Selecting a verified edge for B](reach/shared-edge.png)

## Read the last bend from the connector

In **One cut, two targets**, choose **Roll only**. Look downstream along the connector, with the first inlet axis projected onto the connector cross-section at 12 o’clock. Select A or B on the dial to change the solid preview. The other position is purple. The radii differ to keep the two controls selectable. Only the angles have physical meaning.

For the trap example, A has model roll 60° and B has model roll 43°. The projected direction of the last elbow moves **17° clockwise** from A to B. Reversing the comparison changes the sign. **Replace outlet** also needs a B outlet 1.28125″ longer. A blocked target has no bend setting to show. These are loose joint positions only. A change in preview never releases a pin.

![Downstream view with two loose bend settings](reach/shared-clock.png)

### Extra room on the dial

Select a ray to see the additional turn allowed in either direction from that setting. Both cuts stay fixed. The readout already includes ±0.01″ on each cut and ±0.25° at the loose elbow. The figures stop at the first excluded turn in each direction, even when another angle would work further around the dial.

In **Roll only**, A has about 0.176° extra in either direction. B has only 0.060°. In **Move B → Tight → Travel on tape marks**, preview the 1/128″ adjustment and select B. It lands on a numerical boundary. Do not count on additional rotation there. These are predicted limits for a model, with no allowance for fitting variation beyond the stated inputs.

## Choose cuts for a forgiving last roll

Run `node_modules/.bin/vite-node scripts/reach.ts examples/shared-allowance.json`. The final command `sharedAllowance` asks how far the last elbow can be off in either direction at **both** ends. It varies the cut pair together, retains the independent ±0.01″ saw errors and tests position, direction, fall and stock. The two targets are alternatives. Only one setting is installed.

In this example, the minimum is ±0.25°. Set `denominator` to the marks available on the tape. Set it to `null` for continuous lengths. A held connector retains its exact length on every grid.

| Grid | Connector | Outlet | Total roll error covered on both |
| --- | ---: | ---: | ---: |
| 1/16″ or 1/32″ | 4.5625″ | 5.75″ | ±0.31048° |
| 1/64″ | 4.53125″ | 5.765625″ | ±0.49036° |
| 1/128″ | 4.5546875″ | 5.75″ | ±0.58784° |
| Continuous | ≈4.53934″ | ≈5.76320″ | ±0.62353° |

Larger error boxes contain smaller ones. Each trial therefore removes or retains a nested set of possible pairs. Bisection keeps the last verified `plan.replay` and brackets the limit between `covered` and `rejected` within 0.00001° for a bounded result. Replay with the full JSON lengths. Rounding the continuous values in this table may lose the guarantee. A minimum miss applies to the requested grid and constraints. A numerical interruption yields an unresolved result, and ±180° is the full-circle cap.

### Try the comparison before pinning

Open `/?demo=shared`, choose **Roll only**, then **Compare roll allowance**. Select 1/128″ and compare A and B. **Original pair** restores the starting proposal. Switching targets also clears the choice. In **Tight fit**, only the continuous row is available.

The table reports **total** error at both ends. The dial reports **additional** adjustment at one end after reserving ±0.25°. On the 1/128″ row, ±0.5878° total includes that quarter degree. Accept A to pin the connector, then accept B. Reload preserves the selection. Download both placements to replay the full-precision settings with the stricter error guarantee.

![Roll allowance comparison on a phone](reach/shared-allowance.png)

## Compare a lab save with its remembered outlet

In the lab, include a trap and outlet pipe. Set a possible last elbow position and choose **Remember end**. Try another setting and save. Your current physical tip and direction are **A**. The remembered tip and direction are **B**. Keep the last elbow loose. The solver holds the assembly through the first elbow and looks for one connector that serves both positions. An existing connector pin or installation is binding.

Use `examples/lab-pair-start.json` as a ready-made lab file or run `node_modules/.bin/vite-node scripts/reach.ts examples/lab-pair.json`. This example keeps a 4.5625″ connector. A uses a 5.75″ outlet at 60°. B needs a 7.03125″ outlet at 43°. A loose outlet can be exchanged. A glued outlet cannot.

The terminal command `labPair` returns the unchanged save, each end’s connector range and a proposal if both targets can be covered. If the existing connector works it is tested first as a single exact length. The solver prefers keeping both lengths together and otherwise checks if changing the connector can save a second outlet cut. A retained length is replayed at its commanded value, even at a single-point interval. `plan.replay` accepts A first, pinning a free connector, then applies B. Keep the limits in the command for replay. Numerical tolerances do not account for manufacturing or installation variation.

### Try two ends in 3D

Open `/?demo=pair` for the example. For your own assembly, open **Examples → Compare two ends of a saved job** from the lab after saving. The new tab reads a copy. The original lab job stays untouched.

1. Select **A** and **B** to compare each solid preview with the purple alternative. Try **Top** if the outlets overlap. Inspect the connector length, both outlet cuts and the downstream dial.
2. Accept A to pin a free connector. An installed connector stays installed. Accept B to move only the loose parts. A preview alone never enters the export.
3. Reload to return to accepted steps, then export the job or replay those steps in the CLI. If the original save changes, this copy blocks new acceptances. Export any steps you want to keep before choosing **Fresh copy**.

![Lab copy with a current and remembered outlet](reach/lab-pair.png)

### Change the limits before accepting A

In the two-end comparison, expand **Edit limits**. Enter full cut lengths including buried ends. For an installed connector, the ± value is uncertainty in the measurement. The nominal connector stays fixed. **No cut or roll error** sets just those three uncertainties to zero. The tip radius and direction allowance still apply. Clearing **Check fall** skips grade entirely. An enabled minimum of zero still rejects uphill runs.

Try a maximum outlet of 6″ on the example. B cannot fit. Increase the maximum to 8″. With the original uncertainties the outlet for B is 7.03125″. With no cut or roll error the coarser 7.0625″ mark fits. Reset to the documented limits to compare. A missing or invalid value blocks acceptance and query export. Once you accept A the limits stay fixed for B.

Use **Export query** to reproduce the comparison, including misses, with the CLI. The query contains the initial assembly and both targets via the current and remembered ends. **Accepted steps** records only choices you have actually taken.

### Compare misses at A and B

Select either end. The two values on each line show the miss at the commanded setting and the largest miss allowed by the specified errors on both cuts and the last roll. The sample’s B tip misses by about 0.01475″ nominally. The largest miss is about 0.03162″ against a radius of 0.0345″.

Expand **Measurements and margins** for signed XYZ deviations (tip minus goal), remaining length and angular allowances, grade and limiting settings. Each percentage uses its own budget. The connector and outlet rows use the distance to the closer stock bound. An exact constraint has no percentage. Grade is a separate minimum. The worst position, direction and fall can occur at different settings.

In the CLI, inspect `plan.measurements[0]` for A and `plan.measurements[1]` for B. Replay the worst position with its own connector, outlet and turn. Those lengths include the modeled uncertainty and do not change a pinned part.

## Move B after pinning A

Run `node_modules/.bin/vite-node scripts/reach.ts examples/retarget.json`. The first command pins the connector at A. The final `retarget` command offsets the remembered B position in world XYZ inches, keeping the remembered direction. Every trial starts from the same B, with the 4.5625″ connector held and the 5.75″ outlet available.

| Shift from B (in) | Result |
| --- | --- |
| −1.25, −0.32, +0.12 | Keep the outlet and set the last elbow to about 43.39894°. |
| −1.25, −0.33, +0.12 | Replace the outlet with 5.734375″. |
| +0.25, 0, 0 | No fit for the held connector under these limits. A stays intact. |

The returned `plan.replay` starts after pinning. It uses a single placement command with the full shifted point and the unchanged axis. The remembered end remains the original reference for later moves.

### Try the move on your saved pair

In `/?demo=pair` accept A, then expand **Move B after pinning**. Try **Reuse**, **Replace** and **Miss**. Tap **Original B** to discard the shift. The buttons supply example coordinates. On a saved job use the X, Y and Z fields instead. Positive Z moves upward. Enter all three offsets from the remembered point in inches.

A missed or partial entry keeps the accepted assembly. **Export query** uses the accepted A command followed by the shifted target request. **Accepted steps** includes B only after **Accept shifted B**. Reload keeps the accepted move. The job export keeps the original remembered target so the next move has the same reference.

![Shifted B with a pinned connector and reused outlet](reach/move-b.png)

### How close can the held connector get?

Run `node_modules/.bin/vite-node scripts/reach.ts examples/retarget-miss.json`. Shifting B by +0.25″ along X leaves A pinned and returns no placement. Even the best continuous outlet length needs a 0.044807″ radius, 0.010307″ beyond the 0.0345″ limit. The existing outlet would need a radius of about 1.54492″.

The `minimum` diagnostic reports `kept` and `best`. It uses the same axis, stock, fall and error constraints as the actual solver. A missing result with a reason means a position allowance alone cannot remove that constraint. Neither comparison emits a command. A nonzero shortfall is the additional radius that would be required in the model, not a recommendation to change the limit.

For a fixed connector direction v and outlet axis u, the included angle is fixed. The best allowable roll maximizes the minimum projection of the target onto u across the roll uncertainty. This works for all positive outlet lengths and both connector error extremes because v · u is constant. At that roll the four saw corners give four squared distances in outlet length with identical quadratic terms. A minimum of their upper envelope occurs at a stock endpoint, a stationary point or a pairwise intersection. Each candidate is checked against the full uncertainty range.

### See the closest setting without accepting it

Under **Move B after pinning** try **Miss**, then **Best cut**. A stays solid. Purple shows the nominal comparison for B. The nearest continuous solution under the non-position constraints uses an outlet of about 7.282526″, yet the worst miss still exceeds the requested radius. Select **Keep outlet** to see the same comparison with the existing length.

These overlays do not enter the accepted job or the steps download. The shifted query records the failed request. Try **Reuse** or enter another offset to clear the diagnostic and check a new placement.

![Closest outlet shown only as a comparison](reach/closest-b.png)

### Move just one coordinate

Run `node_modules/.bin/vite-node scripts/reach.ts examples/correct-axis.json`. First accept A. Then `correctAxis` starts from B shifted +0.25″ in X. Change `axisIndex` to 0, 1 or 2 for X, Y or Z respectively. Each trial changes only that coordinate. With a new outlet allowed, the sample finds signed corrections near −0.137634″, +0.020525″ and +0.016128″ respectively. With `reuse: true` no one-axis change within ±0.25″ works here. Other moves remain untested.

The result gives a witnessed distance, a lower bound and the gap in inches. Every fixed setting's worst tip error changes by at most the translation length. The same bound holds after choosing the best setting because the axis, fall, stock and error constraints stay fixed. Each trial excludes the neighborhood inside its excess miss minus a 2e−9″ numerical guard. The search splits the closest remaining intervals until the gap is at most `resolution`, the trial budget runs out or the numerical floor is reached.

**Bounded** means a fit within the requested distance gap. **Blocked** means a position change cannot fix a separate constraint. **Excluded** applies only inside this travel and reuse policy. **Budget exhausted** and **unresolved** may still include a usable proposal in `best.plan.replay`. Use the full precision coordinates for replay. Display digits describe a model, not achievable field precision.

### Try nearby positions in 3D

Open `/?demo=pair` and choose **Accept A**, **Move B after pinning**, **Miss**, then **Find nearby fits**. Each row changes one coordinate of that request. Switch rows to compare the previews or choose **Restore request** to return to the miss. The search uses the signed shifts in the inputs when you press Find. Manual edits clear the rows.

Try **Replace**, check **Find with same outlet cut** and run the search again. A small move in X or Y lets the example keep both pieces. The checkbox filters search results only. **Accept shifted B** commits the visible proposal to this tab. The lab and its remembered end stay unchanged.

![Three possible changes with the connector held and Z selected](reach/nearby-b.png)

### Move B in three dimensions with both pieces kept

Run `node_modules/.bin/vite-node scripts/reach.ts examples/nearest-held.json`. Use the last command’s `shift` of [−1.25, −0.33, 0.12] for **Replace**. Both cuts can stay if the requested position moves roughly (+0.000757, +0.000323, +0.000058)″, a distance of 0.000825″. Change the shift to [0.25, 0, 0] for **Miss**. Keeping both pieces there takes about 1.512″ of movement. This query has no ¼″ travel cap. The axis and all error limits stay fixed.

The admissible rolls depend on direction and fall. At each distance along and away from the connector axis, acceptable target azimuths are symmetric about the nominal outlet azimuth. Moving toward that azimuth can only improve the worst distance over the roll error arc. Therefore the admissible nominal roll closest in azimuth to B also allows the closest translated target. This does not require B itself to lie within the roll range.

For that nominal roll, each possible tip requires the translated target to lie inside a ball with the specified radius. The two lengths vary affinely, so only the four cut corners matter. With roll error below 90° and tolerance smaller than the least forward radial projection of a corner, the endpoint balls keep the target within 90° of the nominal azimuth. The farthest roll then occurs at an endpoint. With zero roll error no such size restriction is needed.

The closest point in the common region is the request itself, a sphere projection, a projection to a pairwise circle or an intersection of three sphere surfaces. Every candidate must satisfy every ball. A positive result replays the full error range. **Empty** requires two tips farther apart than the diameter. **Unsupported** or **unresolved** makes no such claim. Model precision does not guarantee field accuracy.

### Pick the outlet on a tape grid

Run `node_modules/.bin/vite-node scripts/reach.ts examples/nearest-mark.json`. Choose a denominator of 16, 32, 64 or 128. The held connector is the same in every comparison. For **Miss** the results in inches are

| Outlet choice | Cut | Smallest 3D target change |
| --- | ---: | ---: |
| Keep A | 5¾ | 1.511996 |
| Sixteenths | 7¼ | 0.028555 |
| Thirty-seconds | 7 9/32 | 0.012712 |
| Sixty-fourths or finer through 1/128 | 7 9/32 | 0.012712 |

The outlet limits apply after including saw error. For each eligible mark the nominal tip at the nearest allowed roll gives a lower bound on movement after subtracting the position allowance. Marks whose bounds cannot improve the best result are skipped. The example projects two of 126 sixteenths. An unresolved mark that could improve the result leaves the search **incomplete**. Use `best.plan.replay` for the exact tape choice and `same` for the comparison to the old cut. Every successful replay begins with A.

### Accept the precise outlet mark

In `/?demo=pair` choose **Accept A**, **Move B after pinning**, **Miss**, then **Compare 3D moves**. Select a row to preview its cut and the translated position. The movement vector in each row starts at the same requested target. **Restore request** discards the preview.

For two different cuts at the same position choose **Replace**, then compare 1/64″ and 1/128″. Both work with zero target movement. Choose **Accept shifted B** and reload. The selected cut stays in the accepted steps. The exported `retarget` query includes `requestedCut` when a particular outlet is selected. Changing an offset manually releases that cut choice. An unavailable requested cut fails without substituting a different one.

![Comparison of 3D movement and the precise outlet cut](reach/tape-move.png)

### Start with the missed end

Open **Examples → Keep the pipe or cut a new one?** or go straight to `/?demo=pair&case=miss`. The example starts with A pinned and B shifted ¼″ in X. Compare **Keep** with **1/16″** and **1/32″**. The first fraction in each row is the tape division. The next is the physical outlet cut, including insertion. X, Y and Z are signed corrections to that same request.

Choose **Accept shifted B** to record B in this tab. **Restart example** resets only this example. Your normal pair and lab save stay separate.

![Direct comparison of keeping an outlet and cutting a new piece](reach/miss-demo.png)

### Would an arbitrary outlet length help?

Run `node_modules/.bin/vite-node scripts/reach.ts examples/nearest-free.json`. For **Miss**, nine trials bound the smallest movement over all stock lengths between 0.01265003″ and 0.01265045″. The witnessed outlet is about 7.27995438″. A 7 9/32″ tape cut needs 0.01271209″ or less, so unlimited cut precision could save **less than 0.000063″** of movement here. These numbers refer to the model.

At the closest allowable roll, each possible tip at an error corner moves along a straight line with outlet length. Project the target onto the common balls for a probe length. The full solver independently checks a proposed correction across the entire error box before accepting it as an upper bound.

For each corner i, take a unit normal nᵢ from its center Cᵢ toward the projected position. At every length L, a legal position X must satisfy nᵢ · (X − Cᵢ(L)) ≤ radius. Multiply by nonnegative weights and sum. The result bounds the distance from the requested position G below by

    Σ wᵢ (nᵢ · (G − Cᵢ(L)) − radius) / |Σ wᵢ nᵢ|

for nonzero denominator. This is a line in L. The maximum of these lines underestimates the required movement over all stock lengths. The search probes where that maximum is smallest, retaining every earlier bound. A pair of tips farther apart than the diameter can also exclude lengths by projecting their separation onto a fixed direction.

A **bounded** result has a distance gap no greater than the requested resolution. A cutoff or unresolved result may include a verified witness without a tight bound. Use the full replay, including the exact cut, when comparing it to a tape mark.

### How much may the target move?

In `/?demo=pair&case=miss`, set **Movement limit** to the maximum translation of B, in inches. This is a comparison filter only. It does not relax tip tolerance, change the job, select a row or prevent you from previewing the other choices. The suggestion prefers the original outlet, then the coarsest verified grid, then a custom length.

For **Miss**, 1/32″ of movement permits a 7¼″ outlet. At 1/64″ the suggestion is 7 9/32″. Enter 0.01266 to see the custom length. At zero the continuous lower bound excludes a fit. Enter 0.0126502 for an example with insufficient precision to decide. **Any** removes the filter. A row with zero movement already serves the requested point.

![Movement limit and verified cut suggestion](reach/movement-limit.png)

### Finish a fixed last elbow

Run `node_modules/.bin/vite-node scripts/reach.ts examples/finish.json`. The 22.5° pair’s last elbow is installed at 60°. The outlet is still open. A 7″ cut puts ¾″ inside the socket and leaves 6¼″ exposed. Under the example limits the full interval is approximately 6.98731314″ through 7.01267200″. The 7″ cut’s worst modeled miss is 0.023277″ against a 0.0345″ allowance.

The roll uncertainty describes measurement around the fixed orientation. The last elbow never rotates in the placement. Each extreme connector length supplies an allowable interval along the limiting outlet line. Intersect the intervals with stock, then inset by the saw uncertainty. The direction and fall checks use their own worst turns over the full uncertainty range.

A `finish` command takes a request and an optional exact cut. Without a cut it keeps the existing piece when possible, then checks tape marks from 1/16″ to 1/128″ before using the midpoint. Run the returned `plan.replay` through the same CLI. The `finishCut` step checks the original pose and locks, recomputes the allowable interval and checks the physical cut before changing only the outlet extension. A locked outlet or a loose last elbow requires a different operation.

### Inspect the last pipe in 3D

Open **Examples → Finish an installed bend** or `/?demo=finish`. The blue-green pipe is a preview. Select **Socket** to inspect the ¾″ buried end in orange, then **3D** to return. Compare **Shortest**, **Suggested** and **Longest**. Enter a cut directly to check it. The displayed interval is rounded. Its buttons use the original endpoints.

**+¼″ along** changes the suggested cut from 7″ to 7¼″. **⅛″ sideways** cannot be solved by changing length. **Original** returns to the remembered target. Measurement and stock controls let you check a different tolerance or available pipe.

Choose **Accept outlet** to save the result in this tab. Download **Accepted steps** for CLI replay or **Export job** for the lab. To use your own assembly, remember a target, pin the last elbow or mark it installed, leave the outlet free and save. Open `/?demo=finish&case=job` for a copy. A changed lab save requires a fresh copy before acceptance.

![Buried and exposed lengths on the outlet pipe](reach/finish-socket.png)

### Which turns leave a finish possible?

Run `node_modules/.bin/vite-node scripts/reach.ts examples/pin-window.json`. Start with an installed connector and a loose final bend at 43°. With the example errors the usable interval is 59.68343484° to 60.31656516°. A single 6.99997209″ model cut works across that interval. At the center, the simpler 7″ mark also works. A common cut over the full range and a convenient cut for one setting answer different questions.

Let q run from the last intersection to the requested end, v along the connector and u along the outlet. Let L be the nominal outlet cut plus the catalog intersection-to-stop dimension. For connector and outlet errors a and b, define K = |q − a v|² − R² for the desired tip allowance R. Each extreme requires

    2 q · u ≥ L + b + 2 a cos(bend) + K / (L + b)

The right side depends only on length. Minimize its maximum over the four corners. Possible optima occur at stock ends, a stationary point L + b = √K or a crossing of two corners. Multiplying a crossing by the two positive denominators leaves a quadratic. The winning cut minimizes the projection requirement for **every** turn. Intersect its angular windows with grade and direction limits and account for roll uncertainty across the ±180° seam.

The query returns the feasible intervals and a replay near the preferred roll. The three commands move only the free elbow, pin it, then check the outlet cut under the same error ranges. The bare outlet stays bare until the final step. This is a dry geometry check, not permission to glue the fitting.

### Pin just the elbow

Open **Examples → Choose the bend before pinning** or `/?demo=finish&case=pin`. At each edge of the narrow roll window the cut interval collapses to a single model length. The two edge buttons use the exact computed angles. At 60° the example permits a 7″ cut with more margin.

Choose **Pin elbow only**. The pipe remains a preview. Download **Export job** at this point for the bare outlet, or try changing the target and length. **Accept outlet** records the last piece. The accepted steps download starts at the installed connector and includes the setting and pin, then the final cut only once accepted. **Fresh copy** restarts this example.

![Choose a roll inside the allowable window](reach/before-pin.png)

### Can one roll preserve two outlet options?

Run `node_modules/.bin/vite-node scripts/reach.ts examples/shared-bend.json`. The two ends represent alternatives. With cuts on sixteenths, the common interval is approximately 60.11918° through 60.31619°. Pinning at 60.21768° leaves about 0.09850° either way **in addition to** the modeled ±0.25° error. A takes a 7″ pipe and B takes a 7½″ pipe. Either replay produces the same bare pin after two steps.

The discrete query minimizes the same projection requirement over each allowed mark. Omitting `denominator` permits continuous stock. The widest shared interval determines the proposed center, including across the ±180° seam. The `same` result checks for one usable length at that center only. A missing shared length makes no claim about other rolls.

The solver distinguishes a destination that cannot be served individually from two valid destinations whose allowed roll windows never intersect. A search with a tape denominator covers that grid only.

### Keep two finishes open

Open `/?demo=options`. Compare A and B on the same scale. The black tick is the proposed setting. Try **No overlap** to see why picking either individual window can rule out the other finish. Try **Between marks** with continuous stock and with a tape.

In **Two lengths**, choose **Pin bend only** and switch between A and B. The job still ends at the bare elbow. Choose **Accept B** to add the pipe. Reload to see the accepted result, or download the job and replay from this tab. **Start over** only resets the example.

![Alternatives and common roll shown together](reach/options.png)

### One pre-cut pipe for two destinations

Run `node_modules/.bin/vite-node scripts/reach.ts examples/shared-mark.json`. At 60.625939°, maximizing room for the elbow alone gives different tape cuts. A single 7″ piece can still serve both destinations. On a 1/16″ grid its common interval is 60.722461° through 60.986286°. At 60.854374° the two worst misses are 0.058730″ and 0.062596″ within the example's 0.065″ radius.

The `sharedMark` request keeps a separate list of roll intervals for each length. It first excludes lengths that cannot even reach one target sphere at nominal dimensions. It then intersects both full roll windows including the stated saw, connector and angle errors. The default maximizes additional symmetric roll room, breaking ties toward the shorter cut. Set `cut` to choose another returned mark. A miss refers only to the chosen tape grid and limits. Both replays end in the same physical assembly.

### Compare a shared bend and a shared piece

Open `/?demo=options&case=mark` and toggle **Bend only** and **Same pipe**. Each chart uses the same two goals. In **Same pipe** the chart is specific to the selected cut. The star marks the widest angular margin. Changing the tape to 1/128″ in this synthetic example reveals six cuts. Select a length to see the tradeoff.

**Pin bend only** leaves the last socket empty. Both previews now use your chosen mark at the same bend setting, and switching destinations leaves the saved job alone. Accept a finish to add the actual pipe. The two goals allow a 0.065″ miss, so it is possible for one assembly to serve either one. A finer screen grid alone does not increase field accuracy.

![The shared pipe range and two worst misses](reach/shared-mark.png)

### When a tape grid misses

Run `node_modules/.bin/vite-node scripts/reach.ts examples/common-window.json`. The `commonWindow` query considers continuous outlet stock. The two goals are alternatives for one installed connector, one shared bend and one shared final cut. Read these three outputs separately.

- `turns` covers 60.043431° through 60.156947°. Each setting allows some shared cut, which can vary with the roll.
- `plan.span` gives the cut range at the chosen roll. Near 60.100189° the range is 7.026805″ through 7.027183″. Supply a `prefer` angle inside the band to inspect another slice.
- `plan.fixed` gives the much smaller band for that specific midpoint cut, about 60.093975° through 60.106402°. The two replays yield identical assemblies.

For these inputs there is no shared 1/128″ mark on the full dial. Move the two reference cuts from 7.017″ and 7.037″ to 7.020″ and 7.040″ and the center still misses every mark, but a 7 1/32″ cut works at 60.059051°. The examples test the solver’s resolution. They do not imply that the field measurements support those digits.

Inside the roll overlap for individual ends, each end permits a closed interval of lengths. A change in their intersection requires a common boundary or contact with stock. Each limiting error corner gives a quadratic in cut length. The solver eliminates length between pairs of quadratics using a local tangent half-angle variable, checks stock crossings, then tests roots and intervening intervals against the fixed-bend calculation. It also tests angular-error extrema. This is floating-point event isolation with replay. Extremely close contacts remain subject to numerical tolerances.

### See both kinds of grid miss

Open `/?demo=options&case=continuous`. In **Grid miss**, drag the slider to either end. The cut interval closes to a single value. **Try 1/128″** searches the whole roll band and finds no shared mark. Return to **Continuous**, then change **Targets** to **Grid recovery**. The center still has no mark. Choose **Try 1/128″** again to recover the off-center solution.

The first row allows different cuts. The second requires some common cut at each angle. The third uses the specific pipe in the preview. The slider samples positions inside the calculated band, with exact endpoints. Pinning freezes the chosen roll while you switch A and B. The downloadable replay adds the last pipe only on acceptance.

![Continuous common roll and narrower fixed-cut limits](reach/continuous-options.png)

### Reuse the saved loose outlet

Run `node_modules/.bin/vite-node scripts/reach.ts examples/lab-bend.json`. A is the current tip and axis. B is the remembered end. The 7.019″ pipe works in both places if the elbow rotates from 60° to 60.195°. Neither new-cut strategy on sixteenths works. The existing pipe is checked independently at its recorded exposure.

The `labBend` command accepts `limits`, optional `denominator` for new cuts, `strategy` (reuse, single or either) and `stage` (preview, pin, A or B). Omit the strategy to prefer reuse, then one common length, then separate lengths. The pin stage sets aside the loose outlet pipe and pins the elbow. A or B adds the chosen pipe. In all cases `steps` replays from the original job. A free connector is held by the elbow pin and any existing installed records stay installed.

### Try an existing pipe in 3D

Open `/?demo=loose`. A 7.019″ cut already exists. The **New cuts** grid affects replacement choices only. Change it to **Continuous** to compare all three strategies. Expand **Limits** to enter different uncertainties and grade. Turn the purple overlay off to see the proposed assembly alone.

Choose **Reuse my pipe**, then **Pin bend only**. Export the job to check the empty last socket. Switch to B and accept the pipe. **Accepted steps** replays from the original job. A reload retains the accepted result in this tab.

For `/?demo=loose&case=job`, add a trap and an outlet pipe in the lab, remember an end, change the last roll slightly, and save. A change to the lab save disables acceptance in the older copy. Export prior work or use **Fresh copy** to start from the new save.

![Existing loose outlet between grid marks](reach/loose.png)

### Return a pin to the working lab

Open the lab at `/`. With a trap, a loose last elbow and an outlet pipe, choose **Remember current end**. Move the second roll slightly, then choose **Can I keep this pipe?** beside the remembered end. The trial uses the assembly on screen including unsaved edits. **Cancel** discards the trial.

Choose **Pin bend only** in the comparison. **Use bare pin** returns a held elbow with the socket empty. Or choose A or B, accept the pipe and select **Use finish**. The lab replays the verified steps against the source before applying anything. The inspector opens on the resulting part. Only **Save** replaces the lab save.

![Returning a pin to an unsaved assembly](reach/return-bend.png)

### Save a bare pin with both choices

Run `node_modules/.bin/vite-node scripts/reach.ts examples/resume-bend.json`. The example begins after an elbow was pinned, then recorded as installed. Each of the two plans has a single replay command, **finishCut**. The accepted result retains the installed elbow. Neither option needs to rotate it again.

To create this kind of job from the loose pipe example, change the labBend command to **saveBend**. The result remains a version 4 assembly with optional `pendingFinish` data containing the original job and request. The reader reconstructs the accepted pin, compares the geometry, locks and remembered target, then checks both lengths again against the current job. Unusable extra data leaves the basic assembly readable. An older reader can discard the choices when it saves.

### Leave the socket empty and finish later

After **Use bare pin**, select **Save** or **Export**. The choices belong to this exact job. On reload or import look for **Finish this socket** above the part inspector. You can record the elbow as installed and still choose the loose pipe afterward.

Select A or B for a blue preview. You can download its **Replay file**. The ordinary job export and local save still have a bare socket until you explicitly accept a pipe. **Cancel** returns to the bare pin. **Accept A** or **Accept B** places the pipe and clears the pending choices. Save the result to keep it.

Changing the target, changing the held geometry, releasing the pin or fitting another pipe invalidates the pending choices. A stronger installed lock stays installed when the pipe is accepted.

![Choosing a last pipe after installation and reload](reach/pending-outlet.png)

### Pin now and decide later

Open `/?demo=choose`. All saves in this walkthrough stay in this tab. Use **Compare ends and pin the bend**, **Pin bend only**, then **Use bare pin**. Both alternatives preserve the installed 4 9/16″ connector. Save the pin and reload.

You can select **Record bend as installed** in the example and confirm. Preview A for 7″ and B for 7½″. Only the outlet length changes. Accept one, save and reload. **Restart** starts the example over without affecting the ordinary lab job. The trap link is level in the model. Fall checks here apply to the connector and final outlet.

![Two alternative pipes at an installed bend](reach/choose.png)

### Check a pipe in hand

Run `node_modules/.bin/vite-node scripts/reach.ts examples/measured-outlet.json` and change `cut` to the measured full length in inches. Each destination reports the continuous interval after the existing errors, grade and stock bounds. A negative difference is short of the nearest acceptable length, a positive one exceeds it. No cutting procedure is implied. A pipe at or below the ¾″ insertion depth cannot project past the socket face.

The example has a 7″ piece. A accepts it with 6¼″ showing. B is about 0.49388″ short of the minimum and has no placement command. At 7½″ the fit switches to B, with 6¾″ showing. A and B share the same stop and axis. A valid command starts from the installed bend, and only the outlet exposure changes. An empty common interval rules out using one unchanged length at both ends for this pin and these limits.

### Measure the loose pipe in the lab

In `/?demo=choose`, compare the ends, pin the bend only and use the bare pin. Open **Check a pipe in hand**. Enter the entire loose piece, including the ¾″ that will sit inside the hub. For example, 7.502″ leaves 6.752″ exposed and fits B. A has about 0.496″ too much. The bars locate the cut relative to the two saved ranges. The side view shows the hidden section in orange. Choose the end explicitly to accept it. Replay uses the entered length without rounding it to a tape mark.

![Checking both possible ends with the same loose pipe](reach/measure-pipe.png)

### Fit pipe to a fixed elbow in the lab

With the last elbow pinned or installed, an end remembered and the outlet unlocked, choose **Fit pipe to fixed elbow** in the lab. This works with an empty hub or a loose outlet. It takes a copy of current unsaved changes. A separate comparison made before pinning is optional.

To reproduce the example, open [fixed-lab.json](../examples/fixed-lab.json) with **Open** in a fresh lab. The 60° last roll is already installed. Select **⅛″ sideways** to see why a straight piece cannot land there within the current limits. Select **+¼″ along**, type 7.251 and try **Socket**. The ¾″ insertion leaves 6.501″ showing. **Accept outlet** records a trial in the dialog and unlocks its replay download. **Use finish** checks the job and trial again and returns only the fitted pipe to the lab. The goal offsets appear in the dialog, and the original remembered point and axis stay in the job. Cancel leaves the assembly unchanged. Save separately to keep the result across reloads.

![Installed elbow trial with a shifted goal and explicit return](reach/fixed-lab.png)

### Locate the socket stops

Run `npm run --silent reach -- examples/sockets.json`. In another replay, put `{"type":"sockets"}` last. It reports the actual job in inches with Z up. Each unit normal points **out of the fitting**, including on its inlet. The stop is the face center minus 0.75 times that normal. Use the stop for the end of an inserted pipe. Use the face for the start of its visible length. An empty socket has a null connection, irrespective of whether the fitting is held.

In [the fixture](../examples/sockets.json), the 706 X outlet stop is at [6.59375, 0, 1.75]. The first 324 inlet stop is at [9.09375, 0, 1.75]. The connecting pipe therefore measures 2.5″ with 1″ showing. The installed last bend has an empty outlet at [15.891301, 0.414267, −0.599647] with its stop at [15.196218, 0.165707, −0.467065]. The report retains the unrounded coordinates.

Each occupied connection checks the modeled cut end, exposed endpoint, insertion depth and pipe axis against the socket. The theoretical intersection for an elbow places its legs. A rigid trap has no single elbow intersection. See the [dimension audit](#dimension-audit) for the catalog source and assumptions. These checks concern nominal centerlines. Verify field dimensions, body clearance and assembly access separately.

### Look into a fitting

In the lab choose **Pick part**, then **First bend**, **Last bend** or **Trap** when present. The teal rings mark the faces. The amber rings mark the stops ¾″ in. Both ring centers and their planes come from the nominal sockets, while their drawing widths and the translucent fitting bodies are illustrative. The violet dot is the theoretical intersection of the elbow legs. A rigid trap uses its catalog offsets instead.

Drag to orbit, use **Side view** to refit, or select the neighboring pipe to see its buried ends. Under **XYZ and directions**, download the same socket report available through the CLI. When inspecting a fit preview the report describes the preview. **Whole assembly** returns to the wider view. Inspection changes no pipe, pin or saved job.

![Last elbow with an open outlet and fitted connector](reach/bend-stops.png)

[Trap socket view on a phone](reach/trap-stops.png)

### Place a whole pipe by length

Run `npm run --silent reach -- examples/try-piece.json`. The last command is `{"type":"tryPiece","part":"tail","cut":7.502}`. The outlet pipe lands on the stop in the installed elbow. Of the 7.502″ piece, 6.752″ shows. This moves the endpoint 6.752″ from the previously bare face. It overshoots this particular remembered end by 0.502″ while matching the direction.

For a connector, start a fresh command list with `{"type":"tryPiece","part":"pipe","cut":4.511}`. Both ends seat, leaving 3.011″ visible. A 1.25″ piece has a signed exposure of −0.25″ and no plan. A connector may have touching faces. A loose inlet (`lead`) or outlet (`tail`) must have positive exposure. The inlet uses one hub without the trap and two with it. An inlet or connector change translates the downstream free parts along that pipe's axis.

The report includes the two cut ends, movement and optional point and direction errors. To adopt, save the returned `plan.replay` object as a command file and run it through the same CLI. Its `placePiece` command checks the starting assembly, including the locks and remembered goal. The result contains the assembly only. Placement makes no target fit, grade, clearance or installation claim.

### Place a pipe in 3D

Open `/?demo=place`, then **Place a pipe**. The elbow is already installed. Enter 7.502″ to see the difference from the remembered end. **See insertion** shows 0.75″ buried in amber and 6.752″ exposed in teal. Try 7″ for the original end. **Download replay** gives the exact command file for the selected length. **Cancel** leaves the job alone. **Place pipe** applies only that piece. Use **Pin** on the selected pipe to hold it or **Save** to retain the unpinned change in this tab. Restart affects this demonstration only.

In the main lab the same control works with no remembered end. Choose **Connector** and try 1.25″ to see a ¼″ shortfall. Try 4.511″ to leave 3.011″ between the two faces. Changing an upstream length also moves the free parts downstream. The tool disables lengths held by an installed part or a pin. A bare pin with pending outlet choices has its own **Check a pipe in hand** control.

![Inspecting a measured outlet before accepting it](reach/place-piece.png)

### Which single cut gets closest?

Run `npm run --silent reach -- examples/nearest-piece.json`. The installed first elbow holds the trap link. The remaining end is 0.269″ from its remembered point. A 4.811023594″ connector leaves about 0.102942″ of error. A 7.019″ outlet lands on the point to numerical precision. At 1/16″, the closest outlet mark is 7″ with a 0.019″ miss.

The fixed rotations make end movement linear in the change of one cut. Project the goal displacement onto that straight's direction and clamp to its bounds. Only the adjacent grid marks can minimize distance. Marks tied within 10⁻¹²″ of the half step are both reported. Each candidate includes a placement replay and a signed cut change, or null for a new extension. The original assembly competes unchanged even if a length falls between marks. Positions within 10⁻¹⁰″ of the best miss share rank. The common direction error stays in `keep.degrees`.

A zero-exposure extension is excluded. Its limiting distance can be closer than every actual cut. In that case the continuous result reports an unattained bound, with no invented cut at that length. No roll, grade, fitting type or second length varies in this comparison. A small positional error alone cannot establish a connection.

### Compare single cuts in 3D

Open `/?demo=single` and **Compare single cuts**. Select **Connector** under **Closest single change**. Its best length still leaves more than a tenth of an inch. Switch **Cut spacing** to 1/16″ and select the 7″ outlet. Then choose **Continuous** and select the 7.019″ proposal. Changing the spacing alone leaves the pipe in the preview untouched. Selecting a result loads its full precision. Editing the number uses the value you type.

Select **See insertion** or **Download replay** to check the placement. The rolls and first elbow remain fixed throughout this comparison. **Place pipe** applies the selected length, then **Pin** holds it through reload. With a different remembered axis, a positional match can still leave an angular miss. Use the same comparison in the regular lab under **Place a pipe** whenever you have a remembered end.

![Closest connector compared with the continuous outlet cut](reach/closest-piece.png)
