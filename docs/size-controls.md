# Where a drain can increase in size

Open `/sizes.html` for A, B and C. These are new synthetic examples. No photo, installed fitting, archive or junction coordinate is supplied to the solver. A and B have the same pipe ends, directions and outlet options. C uses smaller pipes, a shorter main and a side inlet on the opposite side.

## Results

| Control | Inlet loads | Best arrangement in flow order | Reason |
| --- | --- | --- | --- |
| A | 32 + 4 = 36 DFU | #102 from 3″ to 4″, then #601 4 × 4 × 2 | The 3″ main can carry 32 but the combined 36 exceeds its 35 DFU limit. No through-changing wye for this combination is in the tested stock. |
| B | 31 + 4 = 35 DFU | #601 3 × 3 × 2 | At exactly 35 the 3″ main suffices. No #102. |
| C | 1 + 1 = 2 DFU | #601 2 × 1½ × 1½ | One wye takes both 1½″ inlets and discharges through 2″. It saves a fitting on the same centerline. |
| C with changing barrels unavailable | Same as C | #102 from 1½″ to 2″, then #601 2 × 2 × 1½ | This two-piece solution also appears in the unrestricted results. |

DFU means drainage fixture units. These examples use the project's horizontal capacities from UPC Table 703.2, with no water closets. The synthetic loads stand for groups of upstream fixtures. No claim is made about approval, local amendments or the design of the groups themselves.

**A and B.** P is at (0, 3, 0) with 3″ pipe. S is at (48, 3.5, 30) with 2″ pipe. D is at (144, 0, 0). P and D share a required direction, S can aim toward the run. D is an uninstalled receiver that accepts 3″ or 4″. Hold D to 3″ in A to see the capacity stop. Switch to B with D still held to see why the single unit matters.

The solver locates the wye 78.017″ along the main from P at elevation 1.375″ above D. In A, a 4 3/16″ #102 fits with center from 2.094″ to 69.423″ from P by axial space alone. The model picks 35.758″ to balance the space on both sides. All main sections have ¼″/ft fall. The side has 0.601″/ft. The larger pipe is required by load. No slope exception is needed.

**C.** P is at (0, 1.625, 0), S at (24, 2, −18) and D at (78, 0, 0). The 2″ receiver is fixed. Both layouts join 42.008″ from P at elevation 0.750″ above D. The separate increase sits 18.676″ from P. Main grade stays ¼″/ft and side grade is 0.589″/ft. The checkbox removes only changing-barrel wyes from stock.

## Search and scope

- Positions are inches, positive Y up. Each wye station is solved in 3D from the inlet and target axis before selecting sizes. See [Connection search](connection-search.md) for the angle construction.
- `searchJunctions` with `sizing.loads` follows the tree from inlets to outlet. Each source contributes once. Every section must carry its actual load before any further increase. Both incoming diameters must be no larger than the outlet. This holds at every wye and every separate fitting, including intermediate connections between two wyes.
- The default receiver size is fixed. Other acceptable sizes must be explicitly listed in `sizing.largerOutlets`. Existing calls without sizing keep their constant-size behavior. This experiment does not resize arbitrary runs in the main planner.
- The bounded search tries one direct #102 per straight between nodes, or none. Only catalog rows are considered. Multiple changes can occur along a run that crosses multiple junctions. Inserting an increaser keeps the axis fixed. It cannot make a kink to change slope. Every leg independently goes through the existing grade calculation. The optional conditional ⅛″/ft trial applies only to 4″ sections. A separate test exercises a 4″ run with a steeper 2″ side inlet.
- A #102 reserves its full face-to-face dimension A. The free center interval accounts for any terminal hub reservations. Its midpoint is the single placement tested for interference. The interval is an axial bound, not an assurance of installation access. Centerline lengths are unsuitable as pipe cuts.
- Prefer normal grade, fewer fittings, shorter centerline, then smaller total nominal diameter times section length. This is a preference order, not a price estimate. Nonincident straight pipes are screened using outside diameters. Molded bodies, framing, venting, assembly motion, inverts and detailed hydraulic design remain outside the search. An empty result is restricted to this model.

### Fitting references

[Charlotte Pipe DC-DWV, April 2026](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), ABS dimensions on pp. 10, 13, 51 and 52. The #601 order is outlet × through inlet × side inlet. A two-term wye key abbreviates equal through ports. A three-term key represents an actual changing barrel. A #102 uses small × large along flow. The printed C-control #601 2 × 1½ × 1½ dimensions A/B/C are 3 1/32″, 11/32″, 3⅜″. The older ABS-601 Revit lookup gives 3.50″, 1.06″ and 2.94″ for this row. The controls consistently use the printed dimensions.

### Reproduce

```sh
node_modules/.bin/vitest run tests/junction-sizes.test.ts tests/junctions.test.ts tests/route-fit.test.ts tests/wye-catalog.test.ts
node_modules/.bin/vite-node scripts/size-sweep.ts | python3 -B scripts/size_sweep_check.py
npm run build
# With dist served locally
python3 -B scripts/sizes_viewer_check.py http://localhost:3000/sizes.html
```

The sweep includes 36 × 9 inlet loads at both receiver settings, plus C with both stock settings. The independent Python check bisects the angle, checks the preferred layout against the load threshold, reconstructs the #102 midpoint and checks every section. It verifies 526 layouts, 124 capacity stops and 1,615 sections across 650 settings. These settings repeat two geometries. They are not 650 field installations.
