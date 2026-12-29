# Wall to main · Lane 4 #231

Open **[/wall.html](../wall.html)** on the running app, or use `/?demo=wall`. This viewer has its own 3D scene, controls and file format. It needs a WebGL 2 browser. Install with `npm ci`, run `npm run dev` and open the printed local address with `/wall.html` appended. For the production version use `npm run build` then `npm run preview`.

## Try the rough-in

1. Select **Flow**, then **Below floor**. Trace the 2″ lavatory stub through the wall elbow, plate and subfloor, around the long sweep and into the 3″ main. The main crosses the joist upstream of the wye. The 1½″ vent runs up the wall. The moving dots illustrate the path only.
2. Select **Plate → See section**. The solid wall of the pipe fits. The dashed line for the extra ⅛″ of diameter enters the wood. The image uses one scale for both axes. Switch to **Shallow joist → Joist → See section** to see actual interference in red.
3. Use **Reset → Try new layout**. At 24″ and ⅜″ fall per foot the only site changes are the two proposed 2⅝″ vertical holes. This trial assumes new material. Off-center trials move the proposed holes together. They do not leave an old opening behind.
4. Choose **Cut list → Fixture arm → Pin** or pick the short straight pipe between the stub elbow and the vent tee in 3D. Return to **Route** and choose a 20″ drop. Select **Show original drain path**. The gold line shows the original 24″ layout. The wall cut shortens by 3.998″ and the wye shifts 3.997″ left along X. Both ends of the pinned arm stay put.
5. Use **Next fit** to cycle the four remaining drop positions. Pin the drop to leave only one. Tap a pinned name to release it. **Export** records the full trial with its pins in JSON. **Open** rebuilds the known site, solves from the saved choices, checks both ends of each pin and recomputes measurements. A rejected file leaves the current plan intact. Save before reloading or resetting.
6. **Full** zooms out to the top of the vent. **Full frame** restores the complete deck and joist. **Cutaway** crops lumber for visibility, and in the underside view hides the wall and deck. Calculations always use the complete members. Drag to orbit, pinch or scroll to zoom, and right-drag to pan. The focus button recenters the selected view.

![Comparison at 20 inches with the original path in gold](reach/wall-compare.png)

## What is fixed

The visual reference is Thomas’s photo of white PVC stub-outs in an open stud wall. This is a single-fixture test based on the [wall-pvc](https://github.com/tradesapps/plumbing-planner/blob/1ee94464df887130419edc32d9af57d5e4b31197/findings/planted/wall-pvc/input.json) and [bracket-pvc](https://github.com/tradesapps/plumbing-planner/blob/1ee94464df887130419edc32d9af57d5e4b31197/findings/planted/bracket-pvc/input.json) benchmark inputs, with no measurements inferred from a photo. The planted solutions are never loaded.

World coordinates use inches and Y up. The fixed post-trap arm cut starts at (10, 24, 14). The stack point is (16, 72, 14). The graded main runs from (0, −5, 30) to (52, −6.083333…, 30). The original plate and deck have coaxial openings at X 24, Z 14. The joist runs along Z at X 8. The comparison site has a 9¼″ joist and a 2½″ bore instead of an 11¼″ joist and a 3¾″ bore. Its smaller existing bore cannot pass the 3½″ OD main. No trial drills or enlarges the joist.

The arm and vent terminal directions are free. The added room-side PVC 300 elbow has its outlet stop at the fixed arm cut. Its stub extends toward the room with a 10″ length to the theoretical turn center and ¼″/ft fall toward the wall. The sink and trap are outside the example. A fixture requiring a different axis or a plumb vent needs separate evaluation.

## Nominal calculation

| Trial | Cases passing the modeled checks | Limiting detail |
| --- | ---: | --- |
| Existing | 0 of 4 | At ⅜″/ft the drop clears by 0.0268″ radially but needs Ø2.5715″ with the allowance |
| New layout | 12 of 16 | At ⅜″/ft the same drop has 0.0893″ radial clearance in Ø2.625″ holes |
| Shallow joist | 0 of 4 | Joist bore and pipe overlap by 0.5160″ at the tight side |

The four grades are ¼, ⅜, 7/16 and ½ inch per foot. The trial crosses at X 20, 22, 24 or 26. These are discrete choices for one connection pattern. A failed set does not rule out other routes. The ¼″ wall grade gives only about 0.177″/ft on the diagonal, below the trial minimum of ¼″/ft. At that grade and X 20 the wall sockets also overlap.

For wall fall/run `g`, the arm and descending axes are normalized `(1, −g, 0)` and `(−g, −1, 0)`. The drop passes through the combined plate/deck midplane at Y 0.375. Projection onto the arm locates both the vent tee and the wall elbow. The branch direction is perpendicular to the drop and has dot product `cos(45°)` with the graded main. The positive-Z solution and the main elevation determine the sweep and the wye. No joint play is used. At ⅜″/ft the vent and drop lean about 1.79° in the wall and the branch falls 0.2651″/ft.

Dimensions use the [Charlotte Pipe DC-DWV catalog](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), April 2026. The assumed shoulder offsets in inches are as follows.

| PVC part | Printed page | Construction |
| --- | --- | --- |
| 1½ / 2 / 3 sockets | 10 | Depth 0.687 / 0.750 / 1.500 |
| 300 wall and stub elbows | 26 | 2.3125 per leg |
| 304 long sweep | 29 | 3.25 per leg |
| 401 reducing sanitary tee | 37 | 1.09375 upstream, 1.9375 downstream, 2.1875 side |
| 601 reducing wye | 52 | 4.125 upstream, 0.875 downstream, 4.625 side |

Cuts run between stops. Visible lengths subtract engaged socket depths. The bore check projects the outside cylinder onto both faces of the timber and repeats with the specified extra diameter. The clearance panel checks straight pipe pair spacing and compares the drawn sleeve cylinders and quarter tori against the full framing. The 26″ station at ½″/ft leaves a modeled gap of just 0.0121″ to the right stud. The UI flags modeled gaps below ⅛″ for inspection. That flag is a display aid, separate from the job's bore allowance.

Molded outer shapes, pitch, insertion in the field, dry vent takeoff pattern, fastener protection and structural acceptability remain unverified. This is geometry evidence for one rough-in, with no approval for installation, drilling or code compliance.

Run `npx vitest run tests/wall.test.ts` for the isolated geometry, section, pin and replay checks.
