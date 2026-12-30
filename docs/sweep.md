# When an empty result has a narrow meaning

Try `/sweep.html`. The incoming section stays fixed at both ends of its vertical riser. The lower section uses [the inclined shower assumption](direct.md), Revit stop lengths, a proposed 2⅝″ opening, a tilted vent opening and the return past the joist ends. This experiment varies **only the upper run** from that point.

1. Compare **321 Catalog** and **321 Revit** with Explore depth. The printed takeoffs produce a nominal example with just 0.011048″ of exposed connector and roughly 0.00027″ between the modeled branch envelope and a wall face. That is sensitivity evidence. It cannot support a field recommendation.
2. Set Minimum cut to **1½″**. The hub option is now excluded using either source. **323 Revit** still has an example with at least 1/32″ of requested stack margin. Switching to 1/16″ excludes all four rows.
3. Choose **Entered stack**. At the original centered coordinate all four arrangements fail even with zero additional margin. Explore depth changes the actual stack location. The reported offset and cut lengths identify one solution, not the nearest one.
4. Under **What is covered?** reduce the budget to four checks while exploring depth. Unfinished rows say **Unresolved**. A negative result shows a single illustrative trial in 3D. The interval test is what supports an exclusion.

## Limits of the result

The [upper construction](head.md) uses two 1½″ 321 bends at the riser and a 321 with a connector or a direct 323 spigot at the 2 × 2 × 1½ 601. These are rigid 45° parts. Each short cut ranges continuously from the chosen minimum to 24″. 1.374″ is two assumed full 0.687″ insertions. It does not guarantee space to assemble sockets. Stack depth is fixed or swept from 1½″ to wall thickness minus 1½″. A 1½″ barrel radius already excludes any centerline outside this band within the wall model. The tie height is free. The stack margin applies to its receiving turn and barrel at the wall faces. It is **not** a margin around the whole route. The stud holes are new 2⅛″ proposals with the ⅛″ extra diameter target. An existing set of holes could change the result.

| Upper reference | Part at stack | Center, either minimum | Variable depth, seated minimum | Variable depth, 1½″ minimum | Variable depth, 1/32″ margin | Variable depth, 1/16″ margin |
| --- | --- | --- | --- | --- | --- | --- |
| Print | 321 | Excluded | Example | Excluded | Excluded | Excluded |
| Table | 321 | Excluded | Excluded | Excluded | Excluded | Excluded |
| Print | 323 | Excluded | Example | Example | Example | Excluded |
| Table | 323 | Excluded | Example | Example | Example | Excluded |

The first three data columns use zero added margin. The two margin columns agree across both minimums. The table applies to the supplied control with the stated outer radii. A change in profile, a chase outside the wall, a different route, moving the riser or a different angle all change the domain.

## Covering the range

Use [outward-rounded intervals](../src/bay/bounds.ts) for each stack depth and free connector cut. Include all four pairs of signs. The fixed pitch is 1:48. For each box bound the net signed lateral displacement from the two sloping legs, then the forward projection, final plan heading, second and third corners and incoming lip. For the whole box to fail, a necessary condition must be violated even at the favorable end of its interval. These conditions include the wall envelope and positive reach. They can reject before any opening is considered. A surviving box must supply an actual passing assembly or be split. The production solver returns unresolved if it runs out of checks or still has ambiguous boxes at its size limit. It never excludes a box on a failed midpoint. Only the specified profile model is being excluded.

A separate Python audit uses mpmath bearing intervals with atan2, sine and a different subdivision order. It tests every negative control from the request, without copying the rejection tree. For positives it reconstructs the full route from the cuts, checks both held ends, verifies the 601 and end elbow positions and checks the stud openings independently. The standard example gave **9 witnesses, 39 independently checked exclusions, 0 unresolved** across 48 related queries. These are controlled comparisons, not a field success rate.

```sh
node_modules/.bin/vitest run tests/pass/tie-range.test.ts
node_modules/.bin/vite-node scripts/tie-range.ts | python3 -B scripts/tie_range_check.py
python3 -B scripts/head_replay.py Reach-continuous-cut.json
python3 -B scripts/sweep_viewer_check.py http://localhost:3000/sweep.html
```

The range audit uses mpmath 1.3.0. Open the downloaded trial locally. The packet records both sources, the upper branch cut and stack coordinates. The local section import accepts a compatible ABS job with the inclined shower, a 2″ vent and permission to explore stud openings. The application's permissions do not authorize construction.
