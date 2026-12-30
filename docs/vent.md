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
