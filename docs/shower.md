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
