# Where can the vent rise?

Use `/vent.html` after the [plumb shower experiment](ends.md). Try **Wall**, move the tap and watch the floor crossing move. Try **Low return**. In **New riser**, select **Hold opening** and change the diagonal fall from 0.50 to 0.51″/ft. The tap moves to meet the hole. Switch the 326 offset to the other hand, then inspect **Hole**. Restore the hand, release and **Hold vent**. Undo the pitch change and see the two-end conflict. Moving the downstream wye by itself leaves this vent in place.

These are separate questions about the same drain. The illustration of a tap is a moving example. The wall inequalities cover even positions between slider stops. No answer here establishes a permitted vent or a complete bathroom.

## Wall and stack

Use an arm pointing along +Z downhill from the 706X outlet stop. The full wall depth starting at Z = 0 counts as a possible wall target. This ignores studs, plates, pipe size and known obstacles in favor of a solution. Give the takeoff an immediate turn, any number of bends and all the rise up to the **top** of the deck. The strict test requires at least one unit of rise per unit of plan travel before reaching 6″ above the fixture rim. This is the project screen. A structural exception for a lower horizontal return needs its own decision.

At the upstream stop, let D be depth below deck underside, T deck thickness and S distance to the closest wall face. For any downstream tap t inches away in plan the wall is at least S + t away. Available rise is D + T + gt at grade g. Hence the shortage is at least S − D − T for the whole arm at g ≤ 1. Also show the same test granting all the extra rise up to the assumed rim (6″ above floor) plus 6″. A positive result excludes this path even granting that much height, before any high horizontal offset.

For a fixed stack axis, project the entire travel onto the unit vector from the stack to the original stop. The new distance is at least the original distance plus t times the Z component of that vector. Subtract gt. If the coefficient is negative, allow t to reach the full sloping pipe length. The bound uses outward rounding from the input stop coordinates. No limit on elbow count rescues a failed bound. Moving the trap, changing arm heading or using a separate riser changes the question.

## Low return

Suppose a low line can run back at the same grade below the deck. Through any tap, the depth available at the near face is at most D − gS. Travel along the arm cancels. A 2″ ABS 300 square turn to a near-vertical leg pitched toward the room needs at least (2.25 + 0.75) cos(arctan g) below the deck just for the center of the upper lip. This screen assumes only pipe can enter the opening. A different size, turn, grade or opening changes it. See [ABS references](stack.md).

## Separate opening near the fixture

Use a 401 reducing tee **as a geometry proxy** on its back, with the branch perpendicular to the tilted feed. The [ABS control](shower.md) uses through offsets 1.0625 and 1.9375 and a branch stop at 2.1875. Add 0.687 for its socket. Reserve a 1¼″ lip radius, 1½″ at the run and 1.5″ minimum cuts between 2″ sockets. Bracket the weir projection from the virtual trap corner through the outlet stop. Require the full bracket to fit 4–60″ of developed arm and at most 2″ fall. This does not locate a real weir or check the actual vent opening at the crown.

The 1.9″ OD riser crosses a hypothetical 2⅛″ hole centered halfway through the deck. Use the tilted cylinder sweep at both faces. Distinguish overlap from missing the additional ⅛″ **diameter** target. Moving the tap one inch advances the mid-deck intersection by 1 / cos(arctan g) along Z. With a fixed bore, the required radius is the maximum of distances to a translated, centrally symmetric footprint. It is convex and symmetric about Z alignment even at a constant X offset. Clamp that station to the usable arm range and bisect both sides for the physical and extra-clearance intervals. For a held pipe instead, project its lower end onto the line of possible branch stops. Check both endpoints and the bore. A failed hold cannot export.

The stub stops 12″ above the floor. The opening is a proposal. Check room use, access, shower footprint, actual dimensions, other framing, the dry vent connection, orientation, sizing and the onward path. The local fit retains all conditions of the drain trial, including the 326 bends and the open end assumption.

## Reproduce

```sh
node_modules/.bin/vitest run tests/pass/vent.test.ts
python3 -B scripts/vent_viewer_check.py http://localhost:3000/vent.html
python3 -B scripts/vent_replay.py Reach-local-rise.json
```

The browser script also accepts a local section path as the second argument. The Python replay rebuilds the drain and split cuts, verifies the branch and terminal, checks held coordinates and samples 1,024 cylinder generators on both deck faces as a separate regression check. Sampling alone does not certify clearance.

## A smaller wall turn changes the result

Open `/low.html`. The tap is 24″ past the trap stop. Follow the blue return in **Bay**. Select **Hub lip** and increase the drain diagonal by 0.005″/ft. Now balance the gaps, choose **Trap bottom** and decrease the diagonal by the same amount. Compare **Revit**, **Catalog** and **Add 1/32″**. The ticks are 0.01″/ft apart. Green shows the continuous overlap of the two vertical screens. Other checks remain separate. A zero or negative number is a reading against the assumed envelope, not an assertion about measured ABS.

The strict wall exclusion above stands. This trial changes the vent arrangement and invokes a below-rim exception. **Do not count it as an ordinary vent.** The project screen refers to structural necessity, drainage fittings and grade. Even the existence of a valid structural exception is unsettled. Verify location of the vent opening relative to the drain centerline, allowable connections, adopted rules and vent sizing separately. The open end still needs continuation. No new joist bore is used. A new deck and plate opening is required. The two street bends, absence of a blocking header and the [other drain hypotheses](ends.md) still apply.

### Trial parts and cuts

Use Charlotte [ABS DC-DWV](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), April 2026, with the same stop interpretation as the [shower trial](shower.md).

| Page | Nominal part | Assumed stop offsets in inches |
| --- | --- | --- |
| 52 | 601 reducing wye, 2 × 2 × 1½ | A = 4.25, B = 11/32, C = 3.375. From the intersection go A−B upstream, B downstream and C up the side leg. |
| 32 | 321, 1½ | 1.125 each way |
| 26 | 300, 1½ | 1.75 each way |
| 10 | 1½ socket | 0.687 from stop to lip |

The link cut is 1½″ by default. That leaves only 0.126″ between the two lips at full insertion. Both source choices retain these four printed rows. The switch changes the drain's 326, 706X and **3 × 3 × 2** wye together, using their respective printed or Revit lookup rows. The angled fitting bodies in the view illustrate the connections. The test uses simple declared radii and the physical pipe OD, not collision detection on manufacturing solids. A 1½″ plate, 2⅛″ proposed hole and 1.9″ OD are explicit. The upright rises perpendicular to the reverse feed, tilting slightly toward the room. Intersect its axis at mid-thickness of plate and deck, at half wall depth. At both faces check the cylinder and the separate extra diameter target. Check the stud grid, lateral separation from the inlet, outer bay joist, room within the wall up to the terminal and the tilted high edge of a 1¼″ radius lip. Check the proposed 4–60″ arm band as before. These screens do not test nailing protection, boring permission or an assembly sequence.

### Why a tiny window appears

Set c and s to cosine and sine of arctan(1/48). Uphill on the return is (0,s,−c). A 45° leg with the same rise has Y = s and Z = −(√½ − s²)/c. The remaining unit component points away from the separating joists. This satisfies both rigid 45° connections. Up the final 90° is (0,c,s). The pitch adjustment acts on the diagonal **at the far end of the drain**, leaving these vent directions unchanged.

Let D be depth at the trap outlet stop and Z its longitudinal location. With the pair of 326s, changing the inlet cut moves the trap vertically. Z stays fixed. Let L = 3.375 + link cut + 1.125, z be the proposed wall bore location and H the combined plate and deck thickness. Project the bore midpoint onto the return axis. The resulting elbow depth is

    c²D − (Z−z)sc − (H/2)s² − Ls(1−√½).

Moving the tap along the original feed cancels. Subtract (1.75 + 0.687)c + 1.25s for the high edge of the elbow hub. The conservative trap margin is joist depth less requested clearance, D, Bc and the 1¼″ trial radius. The **hub gap plus c² times the trap gap** is invariant to the drain roll, tap position and downstream wye station. The two heights can both pass only if that sum covers the requested reserves. The actual search bisects each monotone limit over diagonal grades ¼–1″/ft and balances the two gaps. It checks the other constraints at the chosen solution. No sampling count establishes a negative result.

The example gives 0.4247461–0.4295572″/ft with the catalog and default link. A grid at hundredths misses the entire interval. Balanced, each gap is 0.012232″. Requiring 1/32″ at both ends removes that interval. With Revit dimensions the best smaller margin is −0.054991″. Moving the assumed bottom from the outlet projection to the inlet projection can recover A sin(α), about 0.142″ for the Revit trap. That is larger than the combined shortfall. Confirm the actual shape before ruling out the part. Neither source establishes physical fit.

### Replay

```sh
node_modules/.bin/vitest run tests/pass/low.test.ts
node_modules/.bin/vite-node scripts/low.ts | python3 -B scripts/low_replay.py
python3 -B scripts/low_viewer_check.py http://localhost:3000/low.html
python3 -B scripts/low_replay.py Reach-low-return.json
```

The CLI and browser checks accept a final optional local job path. The Python check starts independently at the shower and main, rebuilds the 601 takeoff from both ends, bisects the angle on a cone for the vent link, walks the cuts to the stub and measures the hub and trap limits. Controls span two inlet hands, four vent cuts, three tap locations, three downstream wye positions and five pitches inside each nonempty height band. This is a constructive check on emitted trials.

## Two outside readings that can change the height decision

Open `/low.html?case=height`. Use a vertical section in the installed orientation, with the outlet and return graded at ¼″/ft. The drawing explains the datums schematically. No values here came from a field inspection. Use the same nominal stops, seated lengths and pitch as the trial. If the actual part changes the axis or a takeoff distance, regenerate the route first.

* A is the vertical distance **down** from the center of the 2″ trap outlet socket face to the lowest outside point anywhere on the trap.
* B is the vertical distance **up** from the center of the 1½″ wall turn's incoming socket face to its highest outside point.

The labels refer to the two readings in the viewer, independently of catalog lettering. The socket face centers are observable even when the internal stops are hidden. Measure in the direction of gravity. Include ribs and hub edges. On a fitted assembly extrapolate the pipe centerline to the face. The 2″ ABS 706X drawing on page 57 shows the centerline depth. The manufacturer's [lookup table](shower.md) supplies different centerline dimensions. Neither establishes A. The RFA's Always vertical flag controls family placement. It does not measure the angle between the two connectors. The 710 low-profile trap on page 59 is a PVC item. It is not a replacement in this ABS calculation.

Let K be the **cost** subtracted from c²D in the preceding elbow-depth equation. Let H now denote the allowed depth below the deck underside, after subtracting any bottom clearance. Let m be the extra reserve at each end. The two readings require

    (K + B − 2.437s + m) / c² ≤ D ≤ H − A − 0.75s − m.

The lip offsets account for the 0.75″ outlet socket and the 1.75 + 0.687″ distance back along the return to the other reference. Clip D to the actually attainable range as the downstream diagonal varies between ¼ and 1″/ft. Compare the selected pitch separately. Both limits get harder when their respective readings increase. The two largest readings therefore determine a band common to the entire entered rectangle of uncertainty. The two smallest determine whether any point of that rectangle could work. The result concerns **only these two height limits**. The nominal gap cards, geometry and export keep the original dimensions.

At the example's default link and B = 2.513267″ the largest possible A is about 6.00782″ with the printed drain geometry and 6.00331″ with the Revit drain geometry. The printed exterior proxy gives 5.98335″. Allowing ±1/32″ independently in both readings makes the height decision uncertain. With fixed custom readings, switching references preserves both inputs. The editor does not treat uncertainty as extra joint movement.

Run `node_modules/.bin/vitest run tests/pass/face-height.test.ts`. The test independently visits both actual face centers in 3D and compares nine reading combinations at each of 81 grades. The mobile and desktop checks also exercise source changes, invalid input, model reset and retained custom readings.
