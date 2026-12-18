# Can the solver recover the shared drop and crossover?

**It recovered the crossing in a connected model. All returned layouts failed at least one provisional check.** The [previous trial](CROSSING.md) stopped at two floor penetrations and specified which line crossed above. The new run connects both wall arms, the external shower vent, the toilet, the stack and the main in one coordinate system. The search can leave both the floor crossing and the tie stations open.

![Shared drop and crossover in wall elevation and floor plan, with failed entry, offset and bore checks](findings/shared-drop.png)

## Field facts and assumptions

The washer and lavatory share a 2″ drop before passing through the floor. The photographed 2″ line is a drain below a 1½″ dry vent. Keep the 2×4 fixed. The shower drains elsewhere and its vent enters this wall. No new joist holes are available.

The rest is a hypothesis. [benchmark()](wall.py) uses inches, X along the wall, Y toward the outlet, Z up from the joist tops. The wall is one plane. Studs start at X 0 every 16″. Joist centers are X 43 and 59. Washer and lavatory ports are at (X,Z) = (24,10) and (66,24). The lower washer height is an estimate. X 66 retains the earlier 2″ lavatory shift. **A centered wall mount stays at 64 in its own test and fails at a stud.** The model never moves it automatically. The shower vent enters at X 70 and the stack ends at X 52, Z 96. The toilet is at X 54, Y 16. The 3″ main at X 54 has a center depth of 5.70″ at Y 96. A flat 2×4 at that station leaves 0.263″ barrel clearance, 0.013″ beyond the assumed buffer.

In the shared family, the toilet has an air path along the first stretch of main to a dry takeoff, then through a return and header. The lower arm has a separate vent and the upper arm vents at the drop. **The model does not establish what the photographed dry vent serves or reproduce an additional toilet wet vent.** The separate family permits a wet path via the lavatory only. It is a comparison case that conflicts with the confirmed shared drop. It cannot substitute for the field layout.

## What the solver chose

| Inputs supplied to search | First connected result | Provisional verdict |
|---|---|---|
| Shared drop, dry above, previous 26″ and 46″ ties | Crossover, both arms and vents connected | Rejected |
| Shared drop only | Dry above, 26″ and 32″ ties | Rejected |
| Neither family nor crossing pinned | Same shared result, plus an uncrossed separate alternative at 26″ and 38″ | Both rejected |

The open run tries two explicitly modeled families and returns the first connected example per family. It does not infer the owner's choice between them. It fixes the eligible vent takeoff upstream of the other tie. Both shared-family lines have the same sampled axial rolls from 0.5° through 89°, both sides, straight approaches, turned sweeps and paired 22.5° or 45° offsets. The crossing label comes from a change of side in plan. Segment distances are checked in 3D. The wall search tries a straight riser and offsets clearing an arm at its far end. A full-height shower riser can block that escape.

For the baseline shared run the drain enters the floor at X 51 and the dry vent returns at X 46. The lines cross at X 49.25, Y 7.84. Their centers are 3.82″ and 1.32″ below the joist tops. The closest padded surfaces are **0.054″ apart** with **0.035″ to the floor**. The dry return turns at Z 4.61 and rises beyond the washer at X 20. This is one solution to the modeled obstruction. Its side, heights and wye locations have not been measured.

## Why the result is rejected

| Screen | Shared result | Consequence |
|---|---|---|
| Drain entry ≥ 22.5° | 0.5° axial roll yields 1.20° elevation | Below the trial minimum |
| Dry entry ≥ 45° | 38° axial roll yields 26.74° elevation | Below the trial minimum |
| Vent offsets at or above Z 54 | The low return crosses under the washer arm | Requires a different path or a verified exception |
| Bore ≤ 60% of assumed 3.5″ stud depth | Six 2″ pipe passages require about 2.501″ each versus 2.100″ | Exceeds this screen by 0.401″ per bore |

The bore estimate uses barrel OD adjusted for grade plus ⅛″ total allowance. The project screens are provisional. A change in stud depth to 5½″ removes this bore flag alone. No framing change or new opening is approved. The entry angles are measured from horizontal. Testing an opening against the host centerline still requires the actual molded fitting geometry and the applicable rule for each service.

**A useful early rejection.** For a 45° wye and graded parallel approach, the axial rotation required for 45° dry entry is at least 78.35°. The shortest modeled lead with the ¼″ stub consumes 3.918″ of rise relative to the extended main. The wall has only 3.700 − 0.950 − 0.156 = 2.594″ available. Moving the tie farther along a host with the same grade cannot recover the **1.324″ shortfall**. This bound applies to this approach and fitting family. The [calculation](wall_study.py) uses the actual grade of 1/48.

The 0.156″ uniform radial allowance is optimistic. With 0.250″ per pipe the overpass is already 0.1375″ too tall before roll or extra diagonal fall. The 0.156″ case allows at most about 1.83° of lower-line rotation for this graded crossing, even before those extra losses. Trying a preferred 30° drain roll cannot fix this particular crossing.

## Controls and sensitivity

| Forced change with shared drop | Result under the same provisional screens |
|---|---|
| Straight return only | The arms span the entire bay. Replay of a straightened return detects a washer-arm collision. |
| Joists at 16″ and 19.2″, each shifted −1″, 0″, +1″ | 6/6 connected, 0/6 strict. All 16″ cases and the 19.2″ −1″ case cross. The other two first results are uncrossed. |
| Stud grid −1″ and +1″ | −1″ connects with conflicts. +1″ hits the lavatory port. |
| Washer Z 6, 8, 12 and 24 | 6″ exhausts the sample budget. 8″ and 12″ connect with conflicts. Equal 24″ ports allow at most 0.875″ separation by grade versus at least 5.781″ needed between tees. |
| Shower vent X 86 instead of 70 | First result is uncrossed. All four conflicts remain. |
| Toilet in the next bay | The 3.5″ OD exceeds the 9.25″ / 3 joist screen. No hole generated. |

Counts overlap the baseline. They do not add passes to the earlier 48-case study. A missed sample is inconclusive. The search tries shorter paths with fewer pieces first at each station pair, up to 220,000 floor pairs and 400 full replays per family. Early termination can leave later stations unexplored. The 21 runs include controls and duplicate baselines by design.

## Reproduce and inspect

From this directory with Python 3.10 or later, run the following. Only the plot requires Matplotlib.

```sh
python -m unittest
python wall_study.py
python draw_wall.py
```

Inspect `whole-wall.png` and `wall-results.json`. Each run includes the input, pins, counts, time, bounds and any connected geometry. Under `shared → results → shared → dry above → metrics`, inspect `drains`, `vents`, `entries`, `bores`, `conflicts` and `strict_status`. A caller can distinguish a blocked input, exhausted budget, connected example and failed check. The [replay](wall_check.py) reconstructs the paths and angles from serialized coordinates without calling the solver. It shares dimension tables and geometry helpers. The fully independent code checker in the [roadmap](CHECKPOINT.md) remains future work.

**Next field check.** Trace both ends of the dry vent and the toilet's wet path, then locate the takeoff and first change of direction relative to the joist tops. Measure the main depth at the board, tee heights, stud depth and hub diameters. Use those observations to test another takeoff or approach before changing any fixture or blocking. Fitting bodies, full trap and vent provisions, sizing, plate openings, existing bores, structural approval and assembly access remain unresolved. This study cannot authorize installation.
