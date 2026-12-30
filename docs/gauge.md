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
