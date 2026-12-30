# Turn back at the wall

Open `/reverse.html`. Select **Header**, **Straight bore** and **Tilted bore** in order. These are three different construction assumptions. Switching the third one on proposes a new opening. It never modifies the saved layout. **Vent** looks through the plate, **Trap** shows the plumb inlet and **Main** shows the downstream wye. Select **All** for scale.

## How the turn works

[The direct return](vent.md) took the drain away from the wall before asking the vent to reach it. Try the other way. Use the same [plumb inlet](ends.md) with two fully seated 326 street bends and a square 706X in a tilted frame. Aim the trap toward the wall. Roll the 401 takeoff proxy around the arm, then run past the wall and make two long 304 turns. Pass the first joist at its near end, return in the next bay, then use the [diagonal](ends.md) beyond the remaining joists. Keep the three old holes unchanged. This tests one layout, not every fitting order.

At ¼″ per foot let c and s be cosine and sine of the grade angle. The return points along (0, −s, c). A true 90° turn requires the cross pipe's longitudinal component to be −s²/c. Set its vertical component to −s, then solve for its signed transverse component by unit length. Reflect the return's plan direction about that of the cross pipe and restore the grade. That gives the trap arm direction. The two plan turns differ slightly from 90°. No joint play is assumed.

With span and tail fixed, solve backward from the main. At equal grades moving the wye along the main leaves the incoming assembly in place. Advancing the vent tap changes the required depth linearly while the return stays on the same side of the main. Intersect its vent axis with the requested Z at mid-height of deck plus plate. This fixes the tap and the first vertical cut. The example uses an 8.4″ corner span, 1.9″ cut between sweep stops and a 1.5″ tee-to-sweep cut with zero spare exposed length.

## What changes in the example

- With a header across the near end the two runs need occupied space. Even with no header the modeled turn needs about 5.76″ behind the wall. The wye center is about 54.41″ beyond the far end at the middle setting.
- A plumb 2⅛″ hole at the same midpoint clips the vent at 39°. A tilted hole along the pipe gives 0.1125″ radial clearance. Check the ellipse at both faces, the plate edge, stud footprint and full riser in the wall. Zero roll encounters one stud, 40° the next.
- Moving the wye changes the downstream cuts. Switching between catalog and lookup changes other cuts and the margin under the deck. Each displayed hole follows the selected solution. A real fixed opening requires a separate check.
- The soft allowance is ⅛″ extra diameter. A pipe overlap blocks export. No allowance can override a clash.

## Limits

This is a conditional geometry trial with assumed open ends and a new deck and plate opening. Confirm whether both ends really are open. Assume a flat ceiling at joist depth under the framing and open space beyond. The sweep screen encloses the centerline in tangent triangles and pads by 1½″. This can reject a near miss. Modeled profiles, hub clearance, street seating, trap pitch, the shower drain body and room to assemble need verification. The 22½° bends are an explicit exception if disabled. A 401 represents port positions only. Verify the actual permitted vent takeoff and required rise. The blue pipe ends 12″ above the floor, with a 6″ assumed rim. No connection to a stack is established. The trial grants no drilling, framing, code or installation approval.

## Reproduce

```sh
node_modules/.bin/vitest run tests/pass/reverse.test.ts
node_modules/.bin/vite-node scripts/reverse.ts | python3 -B scripts/reverse_replay.py
python3 -B scripts/reverse_replay.py Reach-reverse.json
python3 -B scripts/reverse_viewer_check.py http://localhost:3000/reverse.html
```

The Python reconstruction uses the cuts and solves angles by bisection. It checks both sweeps using padded arc samples, projects a separate pair of perpendicular axes through the plate and compares the resulting port positions with the exported trial. The CLI samples 2 dimension sets × 3 spans × 3 vent rolls × 13 wye positions. Those trials are variations of one design. They do not measure field success.

## What an empty list can mean

Try `/reverse.html?case=narrow`. In the standalone file select **Tight · 15″**. These diagnostic spacings move the two adjacent studs to 15″ and 12¾″ from the central one. The next test moves just the 15″ spacing to 14.8″. Neither change applies to imported jobs.

1. **Away**, Revit lookup and tilted hole. No 5° mark passes in the tight section. Choose the center around 37.507°. The tee lip has only about 0.002″ of modeled headroom. That is a numerical fit and a reason to measure before relying on it.
2. **Hold vent**. Move the wye, compare the cuts and download a trial. Both vent endpoints remain fixed. Changing end space or header can block the drain. The pin continues to hold the vent. Release it to change the upstream geometry. Reset or loading a section starts a new trial.
3. Choose **Tighter · 14.8″**. Every roll fails for this offset. Now change **326 offset** to **Toward**. A center near 38.47° works under the same framing assumptions. The previous exclusion is still true for its own offset.

### What the colors cover

The 19 marks from −45° to +45° are a comparison. The angle screen covers the continuous tangent interval from −1 through +1 using outward-rounded integer endpoints scaled by 2⁴⁰. It starts from the actual input numbers. A positive turn follows the signed direction used in the scene. Both the shower and main remain fixed. The hole center at half thickness has a fixed Z. Its X and, for an angled hole, direction are free.

The equal-grade construction cancels the longitudinal fall between the wye and the return. This leaves the diagonal's additional drop. The depth of the tee therefore varies linearly with the arm length. X and Z travel per unit vent rise are affine in tangent. Substitute the depth into the equation for Z at the center of the plate and deck, then solve for the arm length. Screen the rise, modeled tee lip, projected riser in the bay and wall, studs, stud seats, hole and plate edges. These are conditions of this model, including its conservative envelopes.

- A negative upper bound on any required margin blocks that entire cell. Only full coverage by such cells gives an exclusion.
- Teal requires nonnegative lower bounds on the vent margins. The displayed center also goes through the complete route check. Other angles in that band have no full-route guarantee.
- Unresolved boundaries remain listed, even if too narrow to see in the strip. Stopping early retains the unvisited remainder. The 4,096 cell-visit limit and depth 18 are independent limits. Labels are approximate.

The CLI runs the three stud layouts, both directions of the inlet offset, both dimensional references and both hole directions. The independent audit uses mpmath 1.3.0 interval arithmetic at 40 decimal digits and a separate plan-yaw and bisector derivation. It verifies every blocked cell, splitting it further where needed, checks gap-free coverage and replays the cuts of the selected witnesses. It does not certify all points in teal or unmodeled material.

```sh
node_modules/.bin/vite-node scripts/roll_screen.ts | python3 -B scripts/roll_audit.py
node_modules/.bin/vitest run tests/pass/roll-screen.test.ts
```

In the 24 designed variants, 14 exclude this roll family and 10 have replayed centers. The 12 selected centers include alternatives in two layouts. Two variants of the same tight example had empty 5° grids. These counts do not estimate the chance of missing a real route.
