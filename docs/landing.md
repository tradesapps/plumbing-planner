# From two tees to a fixed graded pipe

This is a synthetic extension of [the shared-stack control](stack.md). No field observation establishes where the actual stack goes after it disappears below the wall. The new receiving run is a separate test terminal, with a known center and tangent. Venting, access, material approval and structural permissions stay open.

## A negative that didn't survive continuous placement

Use the catalog control in the wall and a 2″ ABS receiving pipe at (36.375, −8.75, 32) falling at ¼″ per foot along +Z. The first trial assumes the deck opening can follow the stack. Stations 32, 34, 36, 38 and 40 inches fail. The 36″ station needs the two elbow lips to overlap by 1.87472″. At 38″ the first hub would rise 2.79673″ past the underside of the deck. Neither is a minor allowance question.

Continuous stack placement gives two bands in inches, [35.326732, 35.732211] and [37.017789, 37.423268]. Each is just 0.40548″ wide. The second bend center is identical at mirror placements. The vertical drop cuts differ because moving the stack changes the height of the washer tee. Holding the floor pipe at both ends permits both choices under the movable-opening assumption. Holding the vertical link fixes the station. An existing opening is a separate constraint.

## Construction

X is across the wall, Y up, Z down the bay. The plate is 1½″, the deck underside is Y = −¾″ and the joists extend down to −12″. Treat the wall as an interior section with through-stud holes. The joists run parallel to the floor pipe on centers X = 28 and 44. The 2″ ABS 321 elbows turn exactly 45°, with 1½″ from virtual corner to stop, plus ¾″ socket depth. Pipe OD is 2⅜″. Two fittings consume 4½″ of center-to-center length before leaving exposed pipe.

Let g be the floor fall per inch. The floor unit tangent is (0, −a, b) with b = 1 / √(1 + g²) and a = gb. Let c = cos(45°). The intermediate direction must have dot product c with both incoming down and outgoing tangent. Thus its Y component is −c, its Z component is h = cb / (1 + a), and its X component is either sign of q = √(a / (1 + a)). For a genuine grade q is positive. Two coplanar 45s alone cannot turn a vertical input onto this graded axis.

For stack station X and target (E, F, G), the distance D between corners is |E − X| / q. The first corner height is F + Gg + D(c − gh). The second is (E, F + (G − Dh)g, Dh). Intersect D ≥ 4½″ with the upper bounds from first hub below the deck and second hub before the target. This gives a closed interval for each sign, then clip to X = 32…40, screen assumed wall envelopes and apply any retained pipe or existing centered bore. The fixed-hole model uses equal, coaxial plate and subfloor holes, allowing lateral pipe movement only. Test physical radius and an extra 1/16″ radial allowance separately.

A band describes the analytic length and location constraints. Replay each reported choice, including body and wall checks. No empty interval from a provisional envelope justifies a general physical exclusion. Tangency uses nominal arithmetic and deserves a separate field check. The existing dry-fitting tool has finite exposure limits. A missing second replay is unresolved. Socket depth is fixed and no joint angular play is introduced.

## Independent controls

Before implementing the inverse solve, [40 controls](../tests/landing/frozen.json) were frozen in commit 86d6d90. [Python construction](../scripts/landing_controls.py) turns the second fitting around the first connector, then rotates the whole pair onto the bay heading. The solver receives just the terminal, pitch and common wall problem. A separate replay uses the earlier fitting tool, then rotates two axes from actual cut lengths and returned roll angles. No generating locations, rolls or cuts are supplied to discovery.

- `node_modules/.bin/vite-node scripts/landing.ts` recovered 5 of 40 using the five stations and 40 of 40 with continuous placement. The largest midpoint discrepancy across reconstructed lengths, positions (inches) and unit directions was below 4 × 10⁻¹⁴.
- `npx vitest run tests/landing tests/stack` checks the known locations only after discovery, including both band edges, held cuts, allowance versus interference, and moving just outside each reference band.
- The controls were constructed to have solutions in this exact family. The sample says nothing about the probability that a random bathroom is routable. It establishes one reason a plausible search can miss real geometry.

## Interactive test

Open `/landing.html?case=grid`. The five markers all miss. Switch to **Continuous**. On the left band, hold the floor pipe and switch to the right. The far terminal and the whole gold pipe remain fixed while the drop changes position. **Bends** looks into the joist bay with the near board removed, **End** looks down the pipe and **Below** shows both joists. Switching cameras does not change the solution.

![Wall, two bends and fixed floor pipe](landing.jpg)

Release the hold, choose **Fixed at 35½″** for the plate and deck, then change to 35¼″. The remaining strip of physically clear pipe misses part of the requested allowance. Fixed at 36″, neither side fits through those coaxial holes, even before the extra allowance. This conclusion concerns only the exact 45° pair. The saved trial contains the assumed opening, any held endpoints, both physical and allowance intervals, and only a replayed connected result has a cut list.

The two roll angles use the Reach dry-fitting coordinate frame. The first roll is measured from the forward horizontal direction towards increasing X around the plumb leg. The second is measured from a turn back towards the original inlet direction. See `src/landing/replay.ts` for the rotations.
