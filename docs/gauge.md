# Check a drilled vent opening

Open `/gauge.html`. The pipe and both elbows are frozen in the [39° upright trial](riser.md), on the lookup dimensions. Measure the difference between the bore center and the pipe center at each horizontal face. Positive X runs along the wall. Positive Z goes deeper into the wall. The sliders describe the average displacement and top minus bottom X drift. The command interface also accepts different Z readings through `gauge`.

| Preset | Assumed measurement | What changes |
| --- | --- | --- |
| On axis | Coaxial hole | 0.1125″ radial gap. 0.0500″ remains after the extra diameter. |
| Offset | Both faces 1⁄16″ toward the front | The pipe clears by 0.0500″. The extra envelope extends about 0.0125″ into wood. |
| Skew | Bottom ⅛″ left and top ⅛″ right | Midpoints agree. The pipe projects 0.0420″ beyond the opening. |
| Contact | Both faces ⅛″ toward the front | About 0.0125″ physical overlap. |

Actual openings, offsets and slopes here are hypothetical, including after loading a local section. The blue outline is the projection of the 1.9″ pipe section, the dashed outline adds ⅛″ diameter. Gold shading beyond the edge marks missing allowance and red marks overlap. The 2⅛″ hole is circular perpendicular to its own axis. The two views look along that axis. A horizontal cut of the pipe becomes an ellipse in this view. Its central point is measured from the drilled axis, not the wall.

## Why the faces suffice

For straight cylinders a horizontal slice slides linearly with height. Project every slice orthogonally to the plane normal to the drill. The hole is now a disk. Distance to its center is convex along each translated point of the pipe perimeter. Check both ends of the height interval, taking the worst point over the whole ellipse at each end. This covers the material in between. The implementation transforms two perpendicular radii, diagonalizes their two-dimensional shape matrix, then solves for the farthest point. It does not approximate the pipe by its center.

For survey error, translate **both** measured centers by the same pair of unknown offsets. Each offset is bounded independently. The four box corners suffice for the worst radial distance by convexity. The edge and stud limits lose the error width directly. Bisection gives the largest common half-width where both the pipe and the opening perimeter meet the specified tests. In the on-axis control, the wall edge limits the physical test to about ±0.0646″ per coordinate. Keeping the additional allowance requires about ±0.0392″ or better. This does not bound independent errors at the two faces, bore diameter or angle errors. Use the skew control to change the angle explicitly.

## Verification

```sh
node_modules/.bin/vitest run tests/pass/gauge.test.ts
node_modules/.bin/vite-node scripts/gauge.ts | python3 -B scripts/gauge_replay.py
python3 -B scripts/gauge_replay.py Reach-opening-check.json
python3 -B scripts/gauge_viewer_check.py http://localhost:3000/gauge.html
```

Python independently rebuilds the route from its cuts, traces the true perimeter at each face and maximizes point-to-line distance in 3D by local numerical refinement. The eight offset trials × four takeoff rolls × two dimension sets are controls. The comparison download includes blocked cases. The enclosed reference route alone uses the ideal hole. Only the comparison checks the displayed measurement.

The footprint check keeps the opening inside the wall depth at both faces and outside the stud seats at the plate top. It gives no edge-distance or structural approval. Assumptions include a single straight passage through both layers, an unobstructed drill path, rigid geometry and the limitations of the lower trial. An opening verdict alone says nothing about whether a different pipe arrangement would work.

## Leave both faces fixed and move the pipe

Try `/gauge.html?case=refit`. The same comparison starts in the standalone file with **Try a new route** and **Load ¼″ offset**. Use exact readings first.

1. **Original** shows contact. The test moves the hole ¼″ toward the front of the wall, leaving the original pipe unchanged.
2. **Center only** aims through the center of that opening. The lower drain now needs 0.005895″ more space than the 6″ provided behind the wall. The original remains on screen.
3. **25 aims** samples a 5 × 5 square in the hole mid-plane, spaced 1⁄32″ apart. Aiming 1⁄32″ deeper than center at a roll of 39.02911° leaves 0.02537″ behind the wall. The extra pipe envelope has 0.01873″ clearance. The arm cut increases by about 0.2189″. Select ±1⁄32″ reading error and the same search no longer finds full margin. The interference-free nominal result remains visible.

The tee must leave the drain at a right angle. Its center moves on an affine line as the arm cut varies, including the elevation needed by the graded downstream connection. Intersect that line with the plane through the target normal to the drain. Recover roll from the direction to the target and solve the wye fraction again at the **original** station. Rebuild the entire rigid lower path and both upright bend hands. Each upper option gets the same cut-selection policy as the riser. The upper terminal is free. The source switch changes the new assembly only, including catalog and lookup takeoffs at the wye. The wye center stays fixed even when socket stops differ.

The two readings are converted to absolute hole centers once. Every placement is checked relative to those same centers. The display ranks by worst signed opening and frame margin over the reading range, then by upright clearance. The separate drain screens still apply. A very small rear or hub clearance is a warning even if the opening itself is generous. A missing alternative can reflect the tested points, part order, ideal coaxial framing precheck or fixed geometry. There is no claim of completeness.

The command compares eight sets of readings, two errors and two new part references. Of the 32 comparisons, 16 have a placement meeting the allowance throughout the chosen error range, 12 of those improve on an original miss. Six have no surviving layout when centered. Python replays both assemblies, checks the series of cuts independently, and verifies the common shower, main, wye station and bore face centers. The independent checks cover the selected trials, not all discarded aims.

```sh
node_modules/.bin/vitest run tests/pass/refit.test.ts
node_modules/.bin/vite-node scripts/refit.ts | python3 -B scripts/refit_replay.py
python3 -B scripts/refit_replay.py Reach-refit.json
python3 -B scripts/refit_viewer_check.py 'http://localhost:3000/gauge.html?case=refit'
```

## When does an empty list mean something?

Try `/gauge.html?case=skew` or choose **25 aims** and **¼″ skew**. Both rolls and tap placements between the sampled aims matter. The extra table asks whether any straight pipe could make the passage, using the specified trap orientation, part reference, grade and reverse sweep arrangement. The takeoff is square to the arm. It is followed by a straight pipe through both layers. The upper bend choice is free above the opening.

- At +¼″ skew the example excludes the pipe itself. That conclusion covers the entire 8–10″ sweep span and 1½–2″ tee connector ranges as well as the single settings. It uses no stud collision or fitting shell estimate.
- At +⅛″ skew a physical placement fits. The extra diameter is excluded. The two conclusions are compatible.
- On-axis or otherwise unresolved, the test cannot give a negative verdict. A separate placement can still establish a witness. **Example fits** is a nominal outcome. **Excluded** survives even a favorable translation in the displayed error box. Change X direction when mirroring a section.

### A necessary condition on both faces

In either X or Z, write b for bore slope per inch of rise, p for pipe slope, H for half the combined thickness, and D for the separation of the two centers in that coordinate at the middle height. The two face center differences are D ± H(p − b). Their largest absolute value is |D| + H|p − b|. A horizontal section of a cylinder of radius r has half-width r√(1+p²) in this coordinate. Containment therefore requires

    |D| ≤ R√(1+b²) − r√(1+p²) − H|p − b|

where R is bore radius. This remains necessary even if the two principal axes differ. Passing both coordinate tests cannot by itself establish full containment.

Initially subtract only r from the available half-width. The resulting rectangle contains every possible pipe center at mid-height. Add the allowed common survey shift. The affine tap position T(L) and fixed drain direction w give w·(C − T(L)) = 0 for a point C in that rectangle. Solve this scalar equation over the whole rectangle and both cut ranges. Bound the two pipe slopes by dividing C − T by its rise. Use those bounds in the inequality above and contract the rectangle. A negative upper bound on the remaining width excludes every placement. An unsupported division or a rectangle left after 12 passes gives no exclusion.

The calculation rounds interval endpoints outward at 2⁻⁴⁰. The actual input face coordinates, including any user adjustments, are the specified data. The independent audit uses 40-digit interval arithmetic, reconstructs the drain from plan yaw and the virtual main tie, and uses separate unit changes for the three cut derivatives. It checks every reported exclusion. It does not certify unresolved cells.

```sh
node_modules/.bin/vitest run tests/pass/gauge-bound.test.ts
node_modules/.bin/vite-node scripts/passage.ts | python3 -B scripts/passage_audit.py
```

The symmetric sweep uses 21 signed drifts, two part references and three common error bounds. Across the resulting 126 comparisons and two cut ranges, the example excludes 60 of 252 pipe tests and 109 of 252 allowance tests. The remaining 335 tests stay open under this bound. These counts overlap. They describe a designed stress test, not a probability. Other takeoff fittings, a bend below the opening, other inlet offsets and different downstream routing are outside this exclusion.
