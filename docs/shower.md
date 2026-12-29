# Floor shower · #230

Open `/?demo=shower`. Choose **Vent hole** in the 3D panel, switch from **Existing holes** to **Rigid angles**, then use **New deck**. The vent view isolates the portion crossing the subfloor. **Reset to original** restores the baseline. The new deck is a diagnostic control, never a proposed change to the original job.

![Shower, trap and vent from the original openings](reach/shower.png)

## Baseline

Use the exact [issue 24 experiment input](https://github.com/tradesapps/plumbing-planner/blob/1ee94464df887130419edc32d9af57d5e4b31197/findings/planted/floor-abs/input.json) in [floor-abs.json](../src/shower/floor-abs.json). The old witness is a test fixture only. World coordinates are X, Y up, Z in inches. The 54 × 60 deck spans Y = −0.75 to 0. The shower is (14, 0, 14), the stack is (22, 72, 22), and the 3″ main falls from (0, −5, 30) to (42, −5.875, 30). This site has no joists. The input fixes terminal positions. For comparison, the original witness also used plumb terminal directions.

The 2.375″ drain just meets the job's 0.125″ extra diameter in a 2½″ opening. The 1.900″ vent physically clears the centered 2″ opening by 0.050″ per side. It misses the requested **diameter** by 0.025″. A centered perpendicular circle is the smallest section of a straight round pipe through this slab. Tilting or translating it cannot cure a diameter deficit. This is a necessary condition for the stated pipe and opening, independent of the elbow search.

## Fitting model

Read the drawing extension lines in Charlotte Pipe [DC-DWV](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), April 2026, ABS. The formulas use the shoulders as stops, with full socket depth added for each lip. These are nominal hypotheses. The catalog does not establish manufactured pitch, allowable deflection or dry insertion.

| Printed page | Part | Datums in inches |
| --- | --- | --- |
| 10 | 1½ / 2 / 3 hub | depth C = 0.687 / 0.75 / 1.5 |
| 37 | 401 2 × 2 × 1½ reducing tee | side stop A = 2.1875, through length B = 3, longer leg C = 1.9375, other leg B−C = 1.0625 |
| 52 | 601 3 × 3 × 2 reducing wye | through length A = 5, outlet B = 0.8125, upstream A−B = 4.1875, side C = 4.65625 |
| 57 | 706 X 2″ trap | A = 6.59375, outlet face at 7.34375, inlet face 1.75 below outlet axis |

The tee is a geometric proxy. Neither the tee pattern nor either orientation has been cleared for use as a vent takeoff. The old witness has both trap ports at the same point. Here the intersection of extended axes is only a construction point. The physical pipe stops are displaced by the dimensions above. A free terminal represents one cut end, with no assumed extra socket. The projected lengths of an invalid layout are diagnostic only.

## Two constructions

1. **Plumb.** The shower and stack set the straight line in plan. Intersect it with the main and project back along the selected fall. At ¼″/ft this reproduces the earlier trap, vent drain axis and main junction coordinates. The old witness starts the vent pipe ⅛″ above its drain node. We intersect the tee axes at a single point instead. Even with a wider vent hole, a plumb inlet and riser each miss a square connection by 1.19349°. The true spatial angle to the graded main is 44.98970°.
2. **Rigid.** Fix the 3D wye angle to 45°. For unit main direction m and fall angle θ, branch direction b has Y = −sin θ, X = (cos 45° − bᵧmᵧ) / mₓ, and positive Z from unit length. Intersect its plan bearing through the shower with the main. Project each terminal onto that 3D branch line, giving perpendicular inlet and vent axes. This keeps all four positions fixed while allowing the terminal directions to tilt. This option cannot serve an already fixed plumb socket. No angular joint slack is used.

At ¼″/ft, the rigid case shifts the vent center by 1.508″ at mid-deck. The control has two **different** openings centered on that case with 2⅝″ and 2⅛″ diameters. They remain fixed when the fall changes. Reversing the tee puts its longer leg toward the trap and causes 0.220″ of overlap there. A clearance calculation accounts for a tilted ellipse at both slab faces, including off-center openings. The maximum radial extent through a straight bore occurs at a boundary plane by convexity.

Run `node_modules/.bin/vitest run tests/shower` for the old coordinate comparison, precise angular residuals, fixed controls and independent ellipse samples.

## Independent check

Select **New deck** with the initial fall and tee orientation. Download the cuts in **Independent replay**. Point the command at that file and explicitly choose the site to check.

```sh
node_modules/.bin/vite-node scripts/shower.ts control shower-control.json
node_modules/.bin/vite-node scripts/shower.ts original shower-control.json
```

The first passes the modeled checks. The second exits 1 with two bore conflicts. Malformed data exits 2. Use `larger` for the vent-only trial. The file supplies no site overrides or verdict. It gives full cut endpoints, nominal sizes, lengths, selected tee orientation, branch grade and unit separating directions. The reader independently reconstructs each fitting intersection using the adjacent endpoints and catalog distances. It checks terminals, fall, turn angles, insertion room, both bore crossings, subfloor and all 15 unordered barrel pairs. The 10⁻⁸ numeric threshold is for floating-point comparisons in inches and unit vectors, never joint play.

The solver selects a separating direction from the closest points of the two finite axes, the two pipe axes, and their common normal. The difference of projected cylinder extents bounds the surface separation from below. A small bound can be inconclusive. On the control the smallest bound is 0.692″ between the branch and main inlet, above the required 0.25″. Replay verifies each projection from the raw endpoints. Its independent bore test uses an enclosing circle and a supporting direction at each deck face. An ambiguous case stays unresolved. The deck is conservatively treated as infinite outside the two declared penetrations. None of these checks establish the outside shapes of fitting bodies.

## Keep both hole centers and finish plumb at the stack

Use `/?demo=shower&vent=return`. Switch between A and B to compare two rolls with identical cuts to displayed precision. Select **Trial · add 1/16″ to both diameters**, then **Require a plumb shower outlet**. Compare **Vent hole**, **Offsets** and **Full height**. Both centers, the shower terminal, main and stack stay fixed. At ¼″/ft the nine tested lower cuts yield seven workable lengths with two sides each.

| Assumptions at ¼″/ft | Passing nominal layouts | Explanation |
| --- | ---: | --- |
| Original holes | 0 of 14 | Need Ø 2.531792″ and 2.041068″ including the specified clearance. Both pipes physically clear the wood. |
| Each diameter enlarged by 1/16″ | 14 of 14 | Outlet position fixed, shower direction free to tilt 1.19349°. |
| Same trial with a plumb shower | 0 of 14 | A direct plumb drop into a square trap forces a level outlet. |

A full return uses four 1½″ ABS 321 hub × hub elbows, DC-DWV page 32, 1⅛″ to each stop. Socket depth is 0.687″ per page 10. Project the unchanged vent hole center onto the branch to get the tee intersection. The inclined vent direction q from the tee through that center is perpendicular to the drain. Fix the first elbow center E at elevation 6″. The two 45° pairs run from q back to q and then from q to the vertical unit vector Y. Choose lower cut 2″ through 2½″ in sixteenths and upper cut 2″. Add 2 × 1⅛″ to each for center spacings L₁ and L₂.

Both upper connector directions v₂ have dot product √½ with q and Y. For each, compute R = stack − E − L₂v₂. Project R and Y perpendicular to q to get P and W. Solve |P − T W|² = L₁²/2 for vertical tail T. Recover the middle center spacing from (R − TY)·q − L₁√½. Discard insufficient lengths and descending vent legs. Reconstruct all four elbow centers and recheck each of the ten cuts and 45 barrel pairs. A parallel incoming axis is outside this construction. The lower and upper cuts are discrete inputs. The link and tail are continuous outputs, with no rounding allowance.

**Why four elbows here?** Fix the same riser line through the vent bore center C, a plumb stack directly above C and upward 45° hub × hub elbows wholly above the deck. Zero or one bend cannot span the 1.194° change. With two bends, the first connector alone displaces the run at least 2 × 1.812 × sin 45° = 2.563″ transverse to q. With three, the two connector projections onto the plane normal to q have nonnegative dot product, since v₁·v₂ − (q·v₁)(q·v₂) = cos 45° × (1 − q·v₂). Their sum cannot cancel that displacement. Yet the last bend on the plumb line can be at most |stack − C| sin(angle(q,Y)) ≈ 1.508″ from the riser line. This bound applies at the specified ¼″/ft and fixed riser line. Other bearings, parts, grades, opening positions or connection patterns are separate questions.

```sh
node_modules/.bin/vite-node scripts/shower.ts wider shower-offset.json
node_modules/.bin/vite-node scripts/shower.ts wider shower-offset.json plumb
node_modules/.bin/vite-node scripts/shower.ts original shower-offset.json
```

Export the free-direction, ¼″/ft trial for this example. The three commands report a nominal pass, a plumb shower conflict, then two bore conflicts. The file retains any plumb shower requirement selected at export. The CLI can also impose that requirement independently.

## A1 · Keep the same cuts under a different reference

Open **Catalog vs. Revit** under the replay panel. All three families are published in Charlotte's product library. Their metadata names Charlotte Pipe and Foundry as manufacturer and SMARTBIM, LLC as the object creator. The families are Revit 2017 files updated in 2019. Use the [actual nominal row for each size](../src/shower/bim.json), regardless of the free-text description on the saved instance.

| ABS part | Catalog | Embedded row | With virtual fitting centers fixed |
| --- | --- | --- | --- |
| [706 X 2″ trap](https://charlottepipe.archbase.io/products/4b76fc43-f85d-4ee4-b990-71dba48919f6) | A 6.59375, B 4.75, C 2.25 | A 6.81, B 4.88, C 2.38 | B − C = 2.50 in both. Arm shortens by 0.21625″. |
| [601 3 × 3 × 2″ wye](https://charlottepipe.archbase.io/products/0c705438-6ce9-4e73-84bc-c4dc5756c4ea) | A 5, B 0.8125, C 4.65625 | A 5, B 0.88, C 4.63 | Main inlet gains 0.0675″, main outlet loses 0.0675″, branch gains 0.02625″. |
| [321 1½″ elbow](https://charlottepipe.archbase.io/products/618e014b-1699-4491-a48f-f37efec3b430) | A 1.125 | A 1.13 | Difference consistent with rounding. Each adjacent pipe loses 0.005″ per end at an elbow. |

These are calculations under the same stop convention. The table fields do not establish that a regenerated solid uses that convention. Socket depths match the selected HL fields. The 401 reducing tee stays at catalog values because we could not verify a matching ABS family. The 400 same-size tee, 404 street tee and PVC models cannot substitute for it. Pipe outside diameters stay unchanged. Model placement flags and these lookup columns do not measure molded angles. A separate section through the exact part's connector axes would be needed to test factory pitch.

The first check holds the cuts **and their endpoints**. Under the second reference the inferred centers no longer agree at the trap, wye or four elbows. The second check holds all fitting centers and terminal positions and recalculates the lengths in a separate copy. The same 14 routes again meet the modeled checks on the wider deck with a free shower direction. Those hypothetical lengths no longer use the same sixteenth-inch grid. Neither set meets the original hole requirements or the plumb shower condition. The scene and downloads always use the catalog.

Download the Revit ZIP for each linked part into a directory as `706X.zip`, `601.zip`, and `321.zip`. The extractor checks the recorded RFA digests, lookup names, column order and row labels against the numeric sizes. In a Python virtual environment, run

```sh
python3 -m pip install olefile==0.47
python3 scripts/read-shower-bim.py /path/to/zips | diff -u src/shower/bim.json -
node_modules/.bin/vite-node scripts/shower.ts wider shower-offset.json table
```

The diff should be empty. The CLI tests the original exported cut endpoints under the table hypothesis and should reject them. Only the UI and tests run the separate recalculation.

## Hold the stack pipe

1. Open `/?demo=shower&vent=return`. The initial plan fails the clearance test. Enable the **1/16″ diameter trial** to isolate the vent path.
2. Start with the 2.0625″ lower cut, side A. Choose **Hold stack pipe**. The straight piece above the fourth elbow turns gold. Both of its endpoints are now fixed. The list shrinks from 14 options to two.
3. Switch to B. The two pairs of bends move to the opposite side. Check the held endpoints by exporting the JSON before and after switching. The stack enters the upper terminal at (22, 72, 22) in both. Try **0.26″/ft**. No sampled return matches the held pipe at that grade. The scene, table and download clear. Set 0.25″/ft again to recover both alternatives.
4. **Release stack** restores the search. **Release and reset** also restores the baseline. This experimental hold is page-local. It does not mark anything installed or change saved lab jobs.

Holding the pipe fixes the fourth center one 1⅛″ stop distance below its lower cut endpoint. Substitute that known tail distance into the projected circle equation. A cut must satisfy the equation within 10⁻¹⁰″ arithmetic precision. The generated stack endpoints must then equal the recorded coordinates exactly. The independent reader checks that same identity. Under the alternative 321 lookup length the recalculated stack would change by 0.005″, so the comparison reports a hold conflict instead of moving it.

![Held stack and alternate vent paths](reach/shower-return.png)
