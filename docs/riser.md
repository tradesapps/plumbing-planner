# Does the vent have room to turn upright?

Try `/riser.html`. In the example the blue pipe previously stopped 12″ above the floor. **Keep length** leaves that pipe exactly where it is for the selected takeoff. **Turn earlier** allows a replacement or recut on the same axis through the same hole. Changing takeoff roll starts a different layout and can move the proposed hole. **Edge** shows why changing the hand of the bend matters.

| Takeoff roll | What the model finds |
| --- | --- |
| 39° | The original pipe clears. None of the four turns clears at that length. 326 + 324 B misses the left stud limit by 0.5307″. Its supported lower cut interval is about 10.2478–17.2955″. Try 13¾″ in place of 18.1388″. The limiting upper assembly margin is 0.0548″. |
| 40° | The original straight run hits a stud. A shorter run and two turns clear. Screening the long run first would lose this option. |
| 37½° | The 326 + 324 B assembly can keep the original pipe. Two hub elbows with the tested connector cannot. |
| 44.987566° | The actual turn is 45° because the drain is graded. A single 321 and an earlier cut work. |
| 22.469966° | One 324 reaches plumb but the modeled tee conflicts with the deck. The upper turn cannot cure it. |

## Dimensions and placement

Use the [reverse arm](return-wall.md), with a 6″ open near end, angled entry and ¼″ per foot. The new parts are 1½″ ABS. From [Charlotte Pipe DC-DWV, April 2026, pp. 32–33](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=32), the hub 324 takes ½″ per end. Street 326 takes ½″ and 1¼″. The [324](https://charlottepipe.archbase.io/products/c6f9a127-e41f-4182-9442-e8f3f6a012c5) and [326](https://charlottepipe.archbase.io/products/cfe460d0-1beb-4817-ba08-f92ba06fd028) Revit lookup rows agree on these takeoffs and give HL 0.687″. These are SMARTBIM, LLC families for Charlotte Pipe and Foundry, updated August 2019. The 321 takes 1⅛″ in print and 1.13″ in the lookup. Use 1.900″ pipe OD throughout. The family POD entries of 1.92″ are not measurements of the pipe or fitting exterior.

Let u be the ascending takeoff and j the plumb axis. Each intermediate unit direction m has m·u = m·j = cos(22½°). Its in-plane component is cos(22½°)(u+j)/(1+u·j). Its remaining component is perpendicular to both, with either sign and magnitude set by unit length. A tangency yields one answer. Virtual corners are 1¾″ apart for a seated street and hub, 2½″ apart for two hubs with a 1½″ pipe. Single bends require the actual turn to match the part.

Translate the upper assembly along u with the lower cut. Intersect the limits from both stud faces, wall depth, plate, socket insertion and the open upper end at 24″ above the floor. Each signed margin is affine in cut length. Include projected pipe section, incoming lip disk and a 1¼″ radius proxy along the bend polyline. Test the selected cut again through the complete lower layout. A sixteenth near the interval center is a convenience. An interval without a mark still gets a continuous candidate.

## Evidence and scope

The CLI uses two dimensional references, two inlet offsets, two roll signs and eight magnitudes. Across 256 part and hand trials, 30 retain full length and 78 pass at the suggested cut, including 48 that fail at full length. These are related trials. The script replays the lower assembly and solves the upper orientation independently by azimuth bisection, checking the frame and both pipe endpoints.

```sh
node_modules/.bin/vitest run tests/pass/riser.test.ts
node_modules/.bin/vite-node scripts/riser.ts | python3 -B scripts/riser_replay.py
python3 -B scripts/riser_replay.py Reach-riser.json
python3 -B scripts/riser_viewer_check.py http://localhost:3000/riser.html
python3 -B scripts/read-riser-bim.py DIRECTORY_WITH_ZIPS
```

The upper end is open. No tie to an existing vent is established. All lower construction assumptions remain, including the space beyond the joists, a new tilted hole, assumed trap pitch and the tee proxy. Check actual envelopes, insertion, access, vent use, framing and permission separately. A proxy conflict excludes only that modeled choice. A close fit is a reason to verify dimensions before construction.
