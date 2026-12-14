# 2″ drain under a 1½″ dry vent

From the rough directory run `python photo_study.py` to write crossing.json and `python -m unittest` to replay the geometry and controls. Run `python draw_crossing.py` with Matplotlib to produce crossover.png. No photos or saved designs are needed.

## What changed

The earlier search gave the two underfloor branches drainage roles and screened out a straight independent vent on the basis of two wall arms at the same height. That missed a possibility. The two lines can exchange positions under the wall. The upper one is a dry vent, so its route can be evaluated separately from the lower drain. The wall arms in the photos also appear staggered in height. This experiment stops at the two wall penetrations. It does not infer the connections above the floor, whether the drain is also a wet vent, or whether a particular vent arrangement is legal.

The search is given this crossing order and the order of ties. It selects penetrations, parallel runs, wye rolls and lead lengths. It tests (1) a turned long sweep with a single correcting elbow, and (2) parallel starts with a pair of 45° or 22.5° elbows. Both start with an idealized transition from vertical to grade. All lengths are inches. The assumed ¼″ of free straight pipe between adjacent faces is adjustable. Center-to-face values come from the ABS 304, 321, 324 and 601 entries in src/data/fittings.ts. Socket insertion, actual molded shapes and assembly access need separate checks.

## What fits under the assumptions

The 3″ main starts at X 54, Y 16. At 96″ its center is 5.70″ below the joist tops. Grade is 1/48. The fixed flat 2×4 has 0.263″ to the main at its far edge, 0.013″ beyond the assumed buffer. The two wyes are at 26″ and 46″ from the wall. These are assumed stations. The wall penetrations are free on a ½″ grid between the framing. Transverse lead offsets are sampled in ¼″ steps from 2½″ to 9½″. The search maximizes the smaller of the two line-to-line and top gaps after screening the other constraints. Counts include pruning and do not count all solutions.

The table uses the optimistic 0.156″ radial allowance along each complete line. This approximates minimum ABS hub wall thickness. A wall thickness is not a measured hub radius. Gaps refer to the padded lines. All three rows use the relaxed drain test described below.

| Wall approach | Crossing from wall | Minimum between lines | Closest to floor |
|---|---:|---:|---:|
| Turned sweeps and 45° returns | 3.50″ | 0.042″ | 0.027″ |
| Paired 45° elbows | 8.50″ | 0.042″ | 0.027″ |
| Paired 22.5° elbows | 14.65″ | 0.040″ | 0.044″ |

The first row has 7″ between penetrations. It still admits candidates with ±1″ changes to either stud or joist grid, considered separately, when the penetrations can be selected again. These are local results and add no passes to the earlier 48 complete jobs.

**Entry assumptions matter.** The plotted solution has 0.5° axial roll on the 2″ drain, equivalent to about 1.20° above horizontal, and 34° roll on the dry vent, equivalent to 24.21°. The drain clears only the grade requirement in this experiment. Applying the previous provisional 22.5° minimum entry elevation to it rejects the crossover. The dry vent trial at 80°, 85° and 89° roll also found no route. The solver does not validate dry vent rise or horizontal travel, trap protection or wet vent eligibility. The earlier angle was a trial assumption, not an established plumbing rule.

## Early rejection rule

At the wall the main extrapolates to 3.70″ depth. At any projected crossing, both lines acquire at least the same grade times the distance from the wall. The upper line needs its radius above its center, plus the sum of both radii down to the lower center. The drain also rises relative to the main by its wye lead length times sqrt(1 + grade²) times sin(roll) / sqrt(2). Dropping all extra diagonal fall and using the shortest legal-length lead gives an optimistic bound.

* With 0.156″ of extra radius, 3.70 − (1.3435 + 2 × 1.106) leaves 0.1445″ for that rise. Any axial drain roll above 1.83° is excluded under this model.
* With 0.25″ of extra radius throughout, the stack exceeds available depth by 0.1375″ even at zero roll. This rules out the uniform padding assumption for this layout. Actual hubs occupy only parts of each run.
* Bare pipe alone gives about 0.270″ between the two lines in its own best sample. The difference is large enough to justify locating each hub and measuring its outside dimensions.

## Choices kept out of the baseline

* **Allow a different downstream X?** Moving the 3″ outlet laterally from 54″ to 50″ at unchanged depth is a sensitivity test. The actual offset is unknown. Starting at 70″, two 22.5° elbows cost 0.017″ of upstream depth and two 45° elbows cost 0.035″. Both can fit in the optimistic model after a fresh search. The 45° case leaves just 0.010″ between lines. With a ¼″ face gap the minimum lateral offsets for paired 3″ elbows are 0.718″ and 2.652″ respectively. In a jog trial use the tail from the second wye onward, replacing the extrapolated upstream main.
* **Is the lavatory wall mounted?** In the separate wall-port test the original center at X 64″ intersects a modeled stud. The wall-mounted setting keeps that conflict visible. If movement is allowed, the earlier complete-job solver suggests −1.75″ as a separate option requiring approval. The older X 66″ benchmark already includes a 2″ move and cannot demonstrate a centered fit.
* **Move blocking?** Keep it at 96″. A hypothetical 6″ change upstream or downstream on the same straight line gives 0.388″ or 0.138″ respectively. Neither changes the wall crossover. Structural modifications are outside this study.

The most useful field checks are the two wall-hole centers relative to the same joist, depth of the main at a known station, both wye rolls and actual fitting diameters. Model the wall arms at their measured elevations before testing a complete network. No fitting-body, floor-penetration, structural or plumbing-code approval is implied.
