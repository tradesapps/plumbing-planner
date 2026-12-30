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

## What should I measure first?

Open `/reverse.html?case=reserve` or select **Tight**, 37.5° and **Compare clearance**. The tight example's tee passes nominally with less than 0.002″ to the deck. Keep the same framing. Try the opposite inlet offset with the 1/32″ reserve, then choose 1/16″. Each row gives the center of a continuous vent band whose center also passed the other modeled checks. Selecting a row replaces the proposed assembly. Comparing rows alone leaves it untouched. Hold the vent and the rows cannot be applied.

Check these five gaps, in inches, on each proposed assembly.

1. From the first 326 lip to the underside of the deck.
2. From the highest edge of the 401 branch lip to the same underside.
3. From the vent's projected outside surface to the nearest stud along the rise.
4. From the plate opening to the nearest stud footprint.
5. From the opening to the closer plate edge, taking both faces into account.

The selected reserve is an optional minimum on **each** of these gaps. For a fixed pose it bounds how much closer a stud face could be along X, how far one plate edge could move inward along Z, or how much taller the lip envelopes could be in Y. It is a separate sensitivity test. It does not change the rigid slope, allow wood overlap, or cover movement of the tap axis, variable insertion, hole misalignment, other obstacles or installation access. Confirm actual part dimensions before treating a small positive gap as useful. Inspect the stud seat and remaining plate material separately for structural limits.

| Designed layouts | No extra reserve | 1/64″ | 1/32″ | 1/16″ |
| --- | ---: | ---: | ---: | ---: |
| At least one replayed center | 10 | 8 | 8 | 2 |
| All rolls excluded for that reserve | 14 | 16 | 16 | 22 |
| Empty 5° lists with a recovered center | 2 | 0 | 0 | 2 |

The same 24 variants appear in each column. On **Tight**, Revit and catalog both clear 1/32″ on the Toward side. At 1/16″ only the catalog trial survives. In the Revit trial the first lip has about 0.0614″. The references imply different cuts and are alternatives to verify against the intended parts. This experiment fixes the distance between sweep centers at 8.4″. Any other distance calls for another check.

```sh
for reserve in 0 0.015625 0.03125 0.0625
do
  RESERVE="$reserve" node_modules/.bin/vite-node scripts/roll_screen.ts | python3 -B scripts/roll_audit.py
done
python3 -B scripts/margin_viewer_check.py 'http://localhost:3000/reverse.html?case=reserve'
```

The audit independently checks every blocked cell, including the clearance requirement, and remeasures all five gaps from reconstructed pipe endpoints and axes on each witness.

## Was the short connector limiting the answer?

Use `/reverse.html?case=cut` or start with Tight, Revit, Toward, 40.625° and the 1/16″ reserve. Press **Find another cut**. The 1.9″ connector cannot meet the selected five margins at any roll on this offset. The search recovers a 1⅝″ connector at 40.625° without changing the selected parts, pitch, tee cut or framing. The opening center moves about 0.0029″, so this is a proposal for a new assembly. Inspect the suggestion before **Apply cut and roll**. Holding the vent disables this search. **Restore 1.9″** resets that length at the current angle.

The two independent variables are the roll tangent in [−1, 1] and distance between 304 corners in [8, 10] inches. Subtract the two 3¼″ setbacks for a cut in [1½, 3½]. Keep the tee-to-sweep cut at 1½″. At each closed rectangle, carry span as an interval through the same construction. Include the clearance from the return's center to both adjacent joists after subtracting half the timber width and a 1½″ envelope. A strictly negative upper bound on a required margin rejects a whole rectangle. Trial points use 1/16″ and ⅛° marks where possible, then the unrounded center. Only a full assembly check can accept a candidate. A failed point never rejects a rectangle.

Stop on a witness, complete exclusion, unresolved regions or a budget of 2,048 visits. Unknowns include boxes that pass these necessary screens but have no verified full route. The independent checker partitions each negative by every span endpoint, checks tangent coverage without gaps across every strip, and re-evaluates each rejection with separate interval arithmetic. Witnesses go through the cut replay. This does not certify hidden framing or the fitting assumptions.

| Same 24 designed variants | Nominal | 1/64″ | 1/32″ | 1/16″ |
| --- | ---: | ---: | ---: | ---: |
| Witness with fixed 1.9″ cut | 10 | 8 | 8 | 2 |
| Witness with free cut | 12 | 8 | 8 | 6 |
| Full exclusion in this cut and roll domain | 12 | 16 | 16 | 18 |

An early search used its entire budget on one further local trial. The short connectors that gave the first bend enough room put the parallel return too close to the next joist. Bounding that return in every rectangle resolved this case. The clearance condition was already part of the full route check.

```sh
for reserve in 0 0.015625 0.03125 0.0625
do
  BRIDGE=1 RESERVE="$reserve" node_modules/.bin/vite-node scripts/roll_screen.ts | python3 -B scripts/bridge_audit.py
done
python3 -B scripts/bridge_viewer_check.py 'http://localhost:3000/reverse.html?case=cut'
```

## Solve around the held vent

Open `/reverse.html?case=hold`. For the same demonstration offline, use the default example, press **Hold vent**, slide **Between sweeps** to 1½″ and set rear space to 5¹³⁄₁₆″.

- The shorter connector forces a longer tee cut. That puts the return about 0.0603″ outside the available space behind the wall.
- Choose **Apply linked cuts**. The new connector is 1¾″. The companion cut is about 1.54395″ and the rear limit now works in the model. Download the trial. Try **Original cuts** to return to the lengths at the instant of the hold.
- At 5¾″, even the original 1½″ tee cut needs about 0.00579″ more behind the wall. This is a nominal shortfall at a modeled envelope, separate from actual material contact. Restore 6″ and use the slider again.

The hold is page-local and includes the vent socket stop and free end, which also fix the proposed hole. The upstream positions are reused exactly. The wye can move with the downstream station range. No vertical or angular slack is applied to the held parts.

### Why a pair of cuts moves together

Let g be grade per inch, b the second turn's incoming direction, w the first turn's incoming direction and hand the transverse sign toward the main. The 45° diagonal uses drop sd, longitudinal travel bz and absolute transverse travel bx per inch. Its extra fall per inch across is (sd − g bz) / bx. Each inch added along a unit direction d costs

    cost(d) = −d.y − g d.z − hand d.x (sd − g bz) / bx

in fixed drop. To keep both vent endpoints fixed, shortening the connector by one inch lengthens the tee cut by cost(b)/cost(w), about 0.293″ in this arrangement. The two virtual corners move linearly. The available space behind the wall gives a minimum span. The minimum seated length of the tee cut gives a maximum. Those two conditions give a continuous interval, before all other checks. The viewer checks 1/16″ connector marks, the original span and the upper endpoint for suggestions. No verified suggestion does not exclude intermediate cuts.

The companion cut stays at solver precision. Rounded displays are for inspecting the geometry. A practical cut, fitting profile, assembly sequence or physical clearance still needs verification.

```sh
node_modules/.bin/vitest run tests/pass/held-turn.test.ts
python3 -B scripts/held_viewer_check.py 'http://localhost:3000/reverse.html?case=hold'
```
