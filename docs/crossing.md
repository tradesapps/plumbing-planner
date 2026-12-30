# Are these openings compatible with a falling drain?

Open `/crossing.html`. Compare **Recorded heights** with **What if graded?**, inspect the outside joists in **Bore**, and switch between the bare outside diameter and the additional diameter allowance. The proposal changes the height of the opening centers in a separate mathematical trial. It never moves the original holes or suggests permission to cut framing.

The default three-gate control is a reduced example of a specific issue in the saved bathroom. Use **Load a saved job** to check the actual input. The file is read locally. The input adapter reads only the authored job, discards saved geometry and does not infer missing holes. It supports a floor shower, perpendicular solid joists, aligned horizontal openings and a horizontal main following the bay. A member number locates the opening across the wall. The vertical coordinate uses the joist top. The support for decimals and feet/inches follows the legacy project conventions. Only members between the two fixture and main axes enter the crossing trial.

## A necessary condition independent of fitting count

Assume a 2″ drain must pass in order through all these openings, with plain rigid pipe in the wood and at least the selected fall per horizontal foot throughout the intervening run. The two end heights are free, giving the pipe every advantage. Exclude the trap itself, a pump, a different bay, a route above or below the members and any new opening. These are conditions of the calculation. The site record alone does not establish that every possible route has those conditions.

Let s be distance across the joists, d depth positive downward, g fall in inches per inch, D hole diameter, w member thickness and P nominal OD plus any requested extra diameter. At each center plane give the pipe a depth range of d ± (D − P)/2. This is generous even for an angled pipe. For any pair i before j the maximum available drop must reach g(sⱼ − sᵢ). Turns can only lengthen horizontal travel. Reject only if outward bounds on these numbers are disjoint. Allow independent center errors in the most favorable directions, never two opposing errors on one hole.

For full horizontal cylinders the stronger check uses the upstream entry face and downstream exit face, adding w to the distance. The vertical half-height of the pipe section at each face is at least P√(1+g²)/2. A straight pipe with no sideways component and grade exactly g attains that bound. For one constant slope, intersect all permitted inlet depth intervals. If disjoint, the red comparison pipe balances the worst end overlaps. That drawing alone cannot exclude more complicated paths.

## Reduced control

Three Ø2½″ openings, level centers, 16″ spacing. Charlotte DC-DWV p. 7 nominal OD 2⅜″. With a ¼″/ft minimum, the required drop across 32″ is ⅔″. Available drop at most ⅛″. Deficit 13/24″. Even two adjacent openings would miss by 5/24″. Across both wood faces the outer pair miss by about 0.57343″. The nearest straight-pipe hypothesis needs opposing height differences of about 0.28672″ per outside center. Changing the common datum or subfloor height cannot close this relative gap.

| Assumption | What follows |
| --- | --- |
| ±⅛″ independent center errors | The center-plane deficit is still at least 7/24″. |
| ±5/16″ independent center errors | The recorded heights still miss. The range permits a different placement that could fit. |
| Centers exactly follow grade, pipe only | Nominal radial room is 0.04662″ per bore. |
| Centers follow grade, extra ⅛″ diameter | Horizontal bores remain about 0.03179″ short in diameter even with ideal heights. |

The project report describes a large drain following a joist bay in the photographed section. It does not verify this multi-joist shower crossing. No measurement was inferred from a photograph. Check whether the entered hole elevations share a datum, whether the bores are truly horizontal and which route the shower actually took. This test makes no structural, vent, installation or code determination.

## Reproduce

- `node_modules/.bin/vite-node scripts/pass.ts /path/to/saved-job.json` prints a reduced profile and six variants. Use a local job file for the input. No prior route or verdict enters the calculation.
- `npx vitest run tests/pass` checks member indexing, error bounds, a restrictive intermediate opening, common height shifts, contact and a separated case where the straight pipe misses but rejection is unwarranted.
- `python3 scripts/pass_viewer_check.py http://localhost:3000/crossing.html` exercises the release UI at desktop and phone widths. An optional second argument loads the original saved example locally.

## Can a single opening reach any point along the main?

The three-hole test assumes all openings are crossed in order. The single-plane test drops that requirement. Pick **one** joist separating the post-trap drain from the main. Keep the branch a gravity drain, at least ¼″/ft, with 2⅜″ OD at that crossing. Its centerline must cross that joist's plane somewhere. This test covers the stated receiver segment and treats all its stations as available. It does not consider an upstream extension, another main, rising branches, a trap crossing the plane, or exits above the joists.

**Why the whole main can be checked at its downstream end.** After any earlier connection the path can continue downstream on the main. The main drains at the required grade. The combined path cannot be shorter in plan than a straight line from the crossing to the most downstream point. This gives every tie-in the advantage of the entire segment. No particular wye or elbow angles are required. All distances are in inches and depths are positive down from joist top.

Let R be the plan distance from the nominal bore center to the end of the main, d the bore depth, h the downstream depth, and g fall per horizontal inch. The best possible change in center position at the joist midplane lies within radius r = (hole diameter − pipe OD)/2. A tilted pipe’s elliptical section still contains a disk of radius OD/2 about the centerline. A center movement of (Δz, Δd) can improve the fall inequality by at most |Δd| + g |Δz|, hence at most r √(1 + g²). With independent height allowances e₁ and e₂ toward the most favorable heights, exclude this opening if r < 0 or if

    d + g R − h − r √(1 + g²) − e₁ − e₂ > 0.

For a route underneath that joist, ignore the actual pipe radius. Even a center touching the joist bottom needs at least the joist depth plus g times the plan distance across to the main. If this exceeds the deepest allowed receiving depth, the underside cannot help. If both choices fail, the joist separates the post-trap drain from that main **within the joist length**, assuming wood is continuous except for the entered opening, with no drilling, trimming, overpass, competing receiver or alternate waste line. Test going around each end separately by allowing the pipe to start at zero depth anywhere beyond that end. A nonpositive lower bound only leaves that bypass open to investigation.

The reduced control has three member planes at 0, 16 and 32, a receiver at 38, and level bores at 4½″ deep. At the last member, the bore route is at least 0.0645″ short and the underside at least 1.125″ short. Both ends remain unexcluded. A depth error of ⅛″ can change that bore verdict. Under an error budget an open bound does not establish that the moving parts can actually meet.

Use the authored horizontal main from a saved job. Its starting elevation must use the joist-top datum. The reader does not silently relocate a main or take its height from a saved route. Check whether any original tool adjusted that elevation. For the local case the two stored main endpoints agree with the entered start, fall and length. Each branch position and all downstream elevations still need a common field datum.

- Run `node_modules/.bin/vite-node scripts/receiver.ts` or supply a saved job path.
- `python3 scripts/receiver_controls.py | node_modules/.bin/vite-node scripts/receiver.ts --controls` checks the independent controls frozen at 9115992. Of 384 cases, the bound retains all 128 known paths and 128 center contacts, and excludes 128 separated cases. These are tests of the necessary condition. They grant the most favorable crossing, independent of wood thickness or fitting access.

## How much does a small difference matter?

Open `/receiver.html`. Select the last opening. Compare **Start** and **End** to inspect two distances to the main. The upper table always gives the branch the most favorable tie-in along that main. The tie-in control changes the point comparison underneath. The dashed guide is a distance measurement. The actual pipe would have to cross the wood and change direction. The bore view shows a centered sample, with no claim of connection.

For the example at the downstream tip, a plan run of 15.51 ft requires 3.877″ at ¼″/ft. With a generous allowance for the pipe's position in the hole, the most available fall is about 3.8125″. The center-only shortfall of 0.0645″ is about 1.64 mm. That small difference warrants checking elevations when the measurement precision is uncertain. It never changes the required grade.

For a horizontal circular bore through a member of thickness w, allow the inlet center to be r above nominal. Crossing the member costs at least w in plan. Then give the exit a shift of up to r along the joist toward the selected station, independent of the favorable inlet shift. The remaining plan length is at least the hypotenuse of the distance across from that face and max(0, along-joist distance − r). This assumes plain pipe through the full bore and a tie-in on the far side of that member. The control now needs at least 0.094″ more fall. Other fitting arrangements through the same plain-pipe opening cannot circumvent this lower bound under the stated assumptions.

Try an independent main height uncertainty of ⅛″. The single opening can no longer be ruled out by these tests. Across all three openings there is still a 0.5417″ conflict at the centers and a 0.5734″ conflict at the faces. Now also allow ⅛″ of independent error on each bore. The center conflict falls to 0.2917″. All of these are best cases for the drain, without assigning probabilities. A common change of datum leaves all relative heights the same.

Before relying on the small number, check the main center height and pitch, heights at both faces of the opening, actual outside diameter and usable diameter, all referred to the same level plane. Verify the intended connection and whether the post-trap drain actually traverses those members. A nonpositive bound means this test is inconclusive. No structural or installation changes are implied.

Run `python3 scripts/receiver_viewer_check.py http://localhost:3000/receiver.html` with an optional local job path. The job stays local and is omitted from exported calculations except for the input section. Plain pipe and the branch comparison use 2″ ABS. The main shown is 3″.

## From the first face through the last opening to a 601

The branch must keep the height it lost earlier in the run. To see the effect on the example set both height uncertainties to ±5/16″ in `/receiver.html`. The individual checks cannot exclude the connection. The holes alone, with downstream height free, can take a straight graded comparison. Yet the full traversal to the main is at least 0.1341″ short. No individual opening, considered in isolation, exposes that conflict.

**Distance only.** Set a downstream plan coordinate z increasing in the direction of the main and depth d increasing downward. Every branch leg must have depth increase ≥ g times plan length. Consequently d − g z never decreases along a route. It stays constant on this main. Apply the following lower bound from the entry to the first opening to the exit from the last, using the two most favorable center shifts independently.

- Start no shallower than the first opening depth minus its radial slack.
- Lose at least g times (the span between the outer axes plus one member thickness). Use disjoint traversals of the first and last faces in order.
- The final exit cannot be farther downstream than the aligned bore station plus the last radial slack. Subtract g times that downstream coordinate from the depth above. Compare to the main's constant d − g z.
- Favorable entry and main height differences subtract from this deficit. Do not sum the separate single-hole and whole-crossing minima. Intermediate heights can rule out more cases.

**Turn + 601.** Assume a rigid 2″ ABS pipe running straight through the last horizontal hole to the inlet hub of a turn whose mouth is wholly beyond the wood. Follow with any nonnegative sequence of graded links, then through the branch stop of a nominal 45° 601 to its center on the main. Count the two disjoint contributions below, allowing every other leg zero extra cost. The model uses the intersections of the extended axes. It does not trace the water surface through a curved fitting.

1. For s = sin(atan g) and c = cos(atan g), every unit tangent has downward component at least s. It crosses the final hole with a downstream component no greater than 2r/w, since its two face centers are each within r of their bore center and are w apart across the joist. From the first hub face to its virtual intersection, the additional cost per true inch is at least max(0, s − 2gr/w). Among [319, 320, 321, 323, 324, 326](street.md) and [300, 304](stack.md) with a hub on the inlet, the minimum face length is 1.25″ by print and 1.44″ by lookup, assuming ¾″ engagement.
2. A unit branch tangent b entering the 601 satisfies s b_down + c b_forward = cos 45°. Consequently b_forward ≤ (cos 45° − s²)/c. Charge the branch stop-to-center length C times max(0, s − g (cos 45° − s²)/c). [Catalog and RFA comparison](shower.md) gives C = 4.65625″ by print, 4.63″ by lookup. No hub engagement is added at the wye.

At exact entered dimensions in the control the overall bound rises from 0.7591″ to 0.8114″ (catalog) or 0.8149″ (lookup). For just the last crossing the catalog gives 0.1447″. These are necessary changes in relative height for this test, with no assertion that those changes suffice. Positive bounds rule out the specified family only. These estimates depend on exact nominal pitch, a fully exterior first hub, horizontal openings and the stated datum. They do not justify any physical change, and omit paths using other crossings and junctions.

Run `python3 scripts/bay_return_controls.py | node_modules/.bin/vite-node scripts/fall-budget.ts --controls`. The Python generator frozen at d5ee34f independently solves headings by bisection and assembles 256 centerlines forward. For each, the necessary test retains the full path and each of the two suffixes starting at later bores. The test does not certify shell clearance. Pass an individual saved job to `scripts/fall-budget.ts` instead of the controls flag for a local comparison.

## Can a return physically line up with a wye?

Start from three known horizontal bores and a parallel graded 3″ main. Restrict to a 2″ ABS 304, one parallel length, 321, a connector and 601. Use the [catalog and lookup dimensions](stack.md), ¾″ insertion on 2″ pipe and 1½″ on 3″. This is a prescribed family. All runs use the same grade. Only the centerline, socket lengths and bores are checked. The inlet is free three inches before the first joist center. The 304 and 321 have center-to-stop distances 3.25″ and 1.5″. End stations leave the entire 601 inside the main, including the socket depths. Stations are distances in plan.

Use coordinates toward the main, down, downstream. For c and s defined above, the main and parallel run have unit axis (0, s, c). The cross pipe must meet that direction at 90°, so its downstream component is −s²/c, slightly upstream. The return must meet the main at 45°, so its downstream component is (cos 45° − s²)/c. The other horizontal components follow from unit length. Take both signs for the return. The cross pipe meets the last hole center in plan. For each cut of the connector the first turn location follows from lateral closure. Put the 321 at the wye station minus the projected connector and setbacks. The height implied by the main at the last crossing is independent of station. The added parallel length takes exactly the extra fall that a later tie-in provides.

For connector cuts from 1½″ to 12″ clip linear constraints on the first hub, intervening pipe, main stations and each bore face. A disk around the oblique ellipse supplies a sufficient, sometimes conservative, screen. A forward replay checks a selected cut and station. A second check evaluates the actual ellipses at both faces, including a separate +⅛″ diameter goal. Failure to find a candidate here alone cannot exclude another angle, grade, receiver, station outside the main or another way through the wood.

The synthetic three-bore example misses at recorded heights. A hypothetical second version centers the openings vertically for a 2″ connector using the catalog and the far side of the main. The third uses those same heights and adds 1/16″ to the opening diameters. These controls are frozen. Changing a cut or a dimension source never shifts the holes to follow. Check structural and other constraints separately. Raising or enlarging an existing opening has not been proposed as a remedy.

- `node_modules/.bin/vite-node scripts/bay-return.ts` compares two parts references on both sides of a main. Supply a saved job path for the original input.
- `python3 scripts/bay_return_controls.py | node_modules/.bin/vite-node scripts/bay-return.ts --controls` gives the inverse search the section and part source, then checks the hidden values separately. All 256 constructed cases at d5ee34f yielded options. Each original cut and station was also inside the corresponding ranges.
- Append `--replay | python3 -B scripts/bay_return_replay.py` for independent verification of the solver's own selections. From an inlet end, side and five cut lengths, follow each branch to the proposed junction and compare the main endpoints. Maximum residual below 6e−14″. The generated cases are internal controls with equal grades, covering both flow directions, both approach sides and two dimension sets. This is neither a blind field study nor a full bathroom search.

### Try a fixed inlet and a movable junction

Open `/join.html` and use **Near side**. The 304 cannot start beyond the joist. Switch to **Return**. The outlet runs past the main and returns via a 321. There is now enough space to start turning, but the branch conflicts with the original openings. **Graded** switches to hypothetical elevations, leaving diameter unchanged. The pipe fits the bores with an allowance shortfall. **+ 1/16″** tests wider hypothetical diameters. It does not model redrilling existing openings. Select a row to see the original ring in white and the test opening behind it. The viewer shows one section of the path, with a free terminal at the inlet.

Hold the inlet after selecting **Graded**. Move the junction along the main. The length of the parallel segment changes. Switch to the Revit lookup. In the example, both ends of the inlet stay fixed, but the 2″ connector becomes 2.02625″ as the 601 C dimension decreases. A change of side that would move the held cut hides the new proposal. Release the hold to choose a new feed.

`python3 scripts/join_viewer_check.py http://localhost:3000/join.html` checks both screen widths. Add a saved job path to run the local file check. Pass a downloaded connection to `python3 -B scripts/bay_return_replay.py FILE`. Models with a visible orange opening warning can be exported for inspection. The verifier tests the bare pipe centerlines and physical fit through the openings only.

### An existing opening cannot be shifted as if the old wood were still there

Use **Can the old hole stay inside a new one?** in `/join.html` to compare one circular envelope against the original opening. Select a different joist and compare pipe only with the additional ⅛″ diameter allowance. The circles deliberately use the original hole even when the 3D route is set to a different hypothetical profile.

Two separate tests answer different questions.

1. **All paths through these openings to this main.** For a maximum circular diameter D, a circle containing the old hole of diameter H may move its center by at most (D − H)/2 in any direction. A pipe section always contains an inscribed disk of diameter P equal to the outside diameter, plus any optional allowance. Its center may move a further (D − P)/2. Use the sum as free radial travel at each wood face, equivalent to a fictitious opening of diameter 2D − H for a pipe of diameter P. This gives independent shifts at both faces and ignores required distances to edges. Apply the earlier full-trip bound with outward rounding. A positive lower bound excludes the family even with this extra freedom. A nonpositive result makes no clearance claim.
2. **One selected route.** Each face section is an ellipse. Use the minor circle inside it for a lower bound. The original disk and both minor circles must each fit. Take the largest diameter needed by any pair. Next use the outer circle around each ellipse, keep the old disk, and grow each pair's enclosing disk until it covers all three. The smallest such candidate gives a sufficient diameter at that center. Convexity covers the straight section between the faces. Check the candidate against both edges and the member ends. A sufficient diameter above the limit cannot by itself prove a failure.

For the reduced three-joist control we use a nominal 9¼″ solid joist, one-third depth diameter cap and 2″ edge distance as in the [earlier checker](https://github.com/tradesapps/plumbing-planner/blob/1ee94464df887130419edc32d9af57d5e4b31197/src/lane3/port-network-checker.ts#L576-L585). On all three the trip still lacks at least 0.1636″ with the pipe alone or 0.2274″ with the additional diameter goal. In the default return the first two envelopes exceed the size limit. The third passes these local checks. No allowance for a designed reinforcement, slots, fresh holes, routing through another bay or running around member ends enters this test. These are modeling constraints, with no decision on structural suitability.
