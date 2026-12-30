# Can we remove both small-angle inlet bends?

Open `/direct.html`. The shower center at the top of the deck, main and framing stay fixed. Switching the setup **replans** the lower path, including the vent opening and wye station. There is no socket play. The diagram exaggerates angles. The 3D assembly uses the actual modeled axes.

At ¼″/ft the pitch angle is atan(1/48), about 1.19349°. Four choices make the missing field information visible.

| Shower | Trap | Result under the stated assumptions |
| --- | --- | --- |
| Plumb | Square, direct | The flow must turn 88.80651° but the part turns 90°. No direct connection. The red pipe ends on the plumb line beside the inlet of the proposed square trap. |
| Inclined by 1.19349° | Square, direct | The outlet must actually point in the required direction. For a ¾″ deck the axis moves 1⁄64″. A 2½″ opening passes the physical test but is about 0.0318″ short of the extra diameter. |
| Plumb | Pitch built in | The two **outward** port axes must be 91.19349° apart. That gives the required flow turn. This is a hypothetical requirement, with no verified molded pitch. |
| Plumb | Square with two 326 bends | This is the [earlier solution](return-wall.md) with a single 321 above the plate. It still requires 22½° parts. |

There is no evidence from the 706X lookup dimensions alone that the second or third row matches an installation. A local file gives a position, not proof of a port direction. A conventional rigid plumb shower and direct square trap cannot be counted under those rows. A larger hole cannot change an axis.

## Construction

For each direct hypothesis the shower fixes the initial point. Move along the specified inlet by an unknown distance to the trap's virtual corner. Move along the graded drain by the selected outlet takeoff and an unknown arm length. The sweep positions and diagonal travel change affinely while the return is on the same side of the main. Solve two linear equations, the main tie-in elevation and the Z position where the angled vent crosses the middle of the deck plus plate. Reject residuals and recheck cuts, trap envelope, sweeps and obstructions. Use the back of the wall and space beyond the joists assumed by the reverse trial.

The vent turns upward via one 1½″ 321 bend. For a 45° actual turn the takeoff must roll 44.987566° about the graded drain. The view uses the positive sign. The command tests both signs. The plumb deck hole is centered at the top, so the required diameter for pipe envelope D at angle β is D / cos β + 2 × deck thickness × tan β. This is a different test from centering the cylinder halfway through the deck.

The trap low point and body radius remain envelope assumptions. The hypothetical pitched version uses vertical inlet dimensions and the selected reach along the graded outlet. No manufacturer geometry was changed. The display stops at the open vent end. It grants no venting, structural, installation or drilling approval.

## Replay

```sh
node_modules/.bin/vitest run tests/pass/direct.test.ts
node_modules/.bin/vite-node scripts/direct.ts | python3 -B scripts/riser_replay.py
python3 -B scripts/riser_replay.py Reach-inlet.json
python3 -B scripts/direct_viewer_check.py http://localhost:3000/direct.html
```

The command tries four port assumptions, both data sources, two roll signs and three hole sizes. Of these 48 example comparisons, 22 produce conditional geometry. These include setups with a lost allowance, a hypothetical port direction, or the small-angle exception. They do not count as strict solutions for a measured site. The replay reconstructs the shower line, lower assembly, deck clearance and uphill turn from the chosen lengths.

## Measuring the 706 X

Open `/direct.html?case=axes`. The interval compares two possible outward angles. With both rays pointing **out** of the fitting, subtract their separation from 180° to obtain the flow turn. The section above the route choices only tests this angle. It never changes a route or grants joint movement.

**Manufacturer data.** The [Charlotte 706 X family](https://charlottepipe.archbase.io/products/4b76fc43-f85d-4ee4-b990-71dba48919f6) is by SMARTBIM, LLC for Charlotte Pipe and Foundry, updated September 2019. The [extracted row](../src/shower/bim.json) gives ND, POD, PID, A, B, HL and C. None specifies this angle. The saved family's vertical placement flag describes placement, and the saved description refers to the 1½″ size. A 2″ connector export needs an actual 2″ instance.

**Drawing.** The [April 2026 DC-DWV catalog, p. 57](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=57) shows the part without an angle callout. The shared illustration is a raster. At native resolution the two face strokes give 267 and 273 center samples. Fitting y against x on the inlet and x against y on the outlet gives outward normals (a, −1) and (1, −b) in pixel coordinates. Their separation is about 90.84°. This assumes the drawn faces are normal to the bores and the picture is undistorted.

For a center uncertainty e pixels, every pair of samples bounds its line slope by (Δy ± 2e)/Δx. Intersect those bounds to find all slopes for which the intercept windows overlap. At 1 pixel no straight line fits one stroke. At 1¼ pixels the two strokes allow 90.135°–91.573°. At 1½ pixels they allow 89.858°–91.855°. These are sensitivity trials on ink, with no claimed calibration. The picture cannot settle the real question.

**Axes.** Choose a square or pitched example and save its JSON for the shape of a local file. For observed points set kind to `points`, supply two pairs of 3D coordinates in inches with each `out` farther from the fitting than `start`, and specify a radial bound `errorIn` per point. Both directions must use the same coordinate frame. The origins may be translated independently. With span L the vector can move within a ball of radius 2e. Tangency gives asin(2e/L) as its worst angular change. Add both cones to test each hypothesis. With 1/32″ per point and equal spans, 3″ can admit both answers, while 24″ separates them even for a reading halfway between. Extending a short measured vector numerically does not improve its accuracy.

**Optional Revit export.** In a separate test model use one isolated 2″ ABS 706 X. Select that instance as IN[0] of a Dynamo Python 3 node running [706x_dynamo.py](../scripts/706x_dynamo.py). Save the OUT string as plain JSON and select Local axes. The adapter reads the two round piping ends and translates each unit normal to an independent 12″ ray from zero, omitting project positions. Zero error compares stored numbers only. Verify the version, instance size and outward convention. The adapter was checked on simulated objects only. No native Revit run or physical measurement is reported.

```sh
python3 -B scripts/trap_figure.py DC-DWV609.pdf | diff - src/pass/trap-figure.json
node_modules/.bin/vite-node scripts/port-angle.ts | python3 -B scripts/port_angle_check.py
node_modules/.bin/vite-node scripts/port-angle.ts axes.json | python3 -B scripts/port_angle_check.py
```

The figure extractor uses PyMuPDF and pins the source hash. The angle verifier uses the Python standard library.
