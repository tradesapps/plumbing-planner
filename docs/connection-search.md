# Pipe ends and shared branches

Open `/connections.html` for two synthetic controls. Neither example uses an installation as its input. The original forecasts at `62b3e20` remain separate. Results from these controls cannot change their score.

For the opt-in load-based search, see [Size controls A–C](size-controls.md) and `/sizes.html`. The examples below use the original fixed diameters.

## Try sharing a branch

The 10 ft example has three free pipe ends upstream and one receiver. The two 2″ inlets have no required heading. The 4″ ends share a direction. There are no supplied junctions.

- With the conditional ⅛″/ft trial enabled, C joins B through a 2″ #600. B joins A through a 4 × 4 × 2 #601. The centerline totals 200.548″. Separate connections to A use 35.955″ more. The table shows the actual sections, elevations relative to D and the inlets carried by each section.
- Set the main to 6 ft and its fall to ¼″/ft. Separate connections run out of room. Sharing one leg works. Lowering C to ¼″ above D rules out both arrangements in this search.
- Any leg below the normal ¼″/ft target requires explicit inspection. Only a 4″ line can use the conditional trial, subject to verification of impracticality and local approval. The exception applies per section. No 2″ or 3″ leg inherits it. An overall surplus cannot pay for an uphill leg.

### What is searched

The fixed-size mode of `searchJunctions` in `src/forecast/junctions.ts` accepts one to five distinct inlets, a receiver and optional directed axes along flow. Positions are centerline points in inches, positive Y up. Sizes are nominal 1½″, 2″, 3″ or 4″. Each possible straight through-run has to match the receiver size and respect both end directions.

Try each remaining source on every existing straight, recursively. Let the projection of the source onto the target line be at station t and its perpendicular separation be d. A forward 45° wye must be at station t + d. This is a 3D construction, including fall. Reject an out-of-segment placement, wrong heading, larger side inlet, missing row or insufficient space. Split the parent edge, preserving the reservations at both ends. An inserted wye creates just one new side inlet. Follow each source once to D and record it on every traversed edge. These labels describe connectivity. Pipe capacity and fixture units are outside this model.

Deduplicate complete directed trees, check grades at the actual junction points and screen nonincident legs for pipe outside diameter. Prefer the normal grade before comparing total centerline length. Centerline length includes fitting space and is unsuitable as a cut list. Only straight, constant-diameter runs and these ABS all-hub wyes are searched. The solver does not place changes of barrel size, offsets, tees, traps, framing holes or supports. Molded fitting bodies, access, venting and installation sequence remain unverified. No candidate here establishes general infeasibility.

## Try a return

Select **180° return**. The synthetic 2″ uprights require upward travel at the start and downward travel at the finish. A direct shortcut misses the two axes. Two ABS #300 quarter bends each reserve 2¼″ to the stop and ¾″ for the socket. At 8″ separation the two faces have 2″ between them. At 6″ they touch. At 4″ they overlap by 2″. The descending vent example stays yellow for inspection. This checks one geometry and says nothing about a side tee, street pattern or different size.

For route candidates, optional `fromAxis` and `targetAxis` on `RunSpec.search` refer to the direction of travel. A retrace cannot be scored as a single elbow. Directional trials use rigid turns. The normal planner excludes failed and conditional candidates from automatic recommendations.

## Catalog and checks

[Charlotte Pipe DC-DWV, April 2026](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), pp. 10, 26 and 51–52. For #600 and #601, A spans both run stops, B is downstream and C is the branch. Reserve A − B upstream and add the matching hub depth to each leg. The catalog key is barrel × side inlet. For example, ABS #601 key `4x3` has two 4″ run ports and one 3″ side port. A = 6 19/32″, B = 1″ and C = 6″. The PVC row differs. A reducing wye with a constant barrel does not increase the size of its through pipe.

```sh
node_modules/.bin/vitest run tests/route-fit.test.ts tests/wye-catalog.test.ts tests/junctions.test.ts
npm run build
# With dist served locally
python3 -B scripts/connections_viewer_check.py http://localhost:3000/connections.html
```

The browser check also accepts the path to a self-contained HTML copy. It supplies its contents to an offline Chromium page and rejects network requests.
