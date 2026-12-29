# Charlotte Pipe 2″ ABS elbows in Revit

**Keep the catalog dimensions for now.** Charlotte's 324 ABS family table and the current ABS catalog disagree on dimension A. For two 22½° bends in a parallel offset, substituting the Revit table value in our formula shifts the outlet by almost ¾″. That is a reason to verify the part before cutting.

| Hub × hub | Official family | Saved angle | 2″ table HL | 2″ table A | Catalog ABS C | Catalog ABS A |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [ABS 321](https://charlottepipe.archbase.io/products/618e014b-1699-4491-a48f-f37efec3b430) | [Revit ZIP](https://smartbim-library-production.s3.amazonaws.com/manufacturers/85d0ca5b-7f51-444e-8b53-6000e1106548/products/618e014b-1699-4491-a48f-f37efec3b430/Revit.zip) | 45° | 0.75″ | 1.50″ | 0.75″ | 1.50″ |
| [ABS 324](https://charlottepipe.archbase.io/products/c6f9a127-e41f-4182-9442-e8f3f6a012c5) | [Revit ZIP](https://smartbim-library-production.s3.amazonaws.com/manufacturers/85d0ca5b-7f51-444e-8b53-6000e1106548/products/c6f9a127-e41f-4182-9442-e8f3f6a012c5/Revit.zip) | 22.5° | 0.75″ | **0.69″** | 0.75″ | **0.50″** |

Both families are Revit 2017, SmartBIM object version 3, updated August 26, 2019. [Extracted rows and RFA hashes](bim.json). The saved nominal diameter in each file is 1½″. The free-text descriptions say “1 1/4 PVC” and “8 ABS” respectively. Use the ABS model, material and lookup table name and select the row with ND = 2. The [April 2026 catalog](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=33) separates ABS and PVC on printed page 33. The 2″ PVC value 11/16″ rounds to 0.69″. This is a clue only. The reason for the ABS discrepancy is unknown.

## What the numbers change

Use two identical bends in an S with parallel open ends. Hold the inlet face fixed. Use a 4½″ cut and assume ¾″ insertion per end, leaving 3″ exposed. Apply the [catalog interpretation](../reach.md#dimension-audit) to both sets of inputs as a sensitivity check. F is the distance from the intersection of the extended axes to the face, A is the distance to the stop, and F = A + depth. Here A means the fitting dimension. The bench sheet uses the letter A for the full cut.

| Inputs | Face leg F | Sideways between axes | Forward between open faces |
| --- | ---: | ---: | ---: |
| 321, both | 2.250″ | 5.30330″ | 9.80330″ |
| 324, catalog | 1.250″ | 2.10476″ | 7.58134″ |
| 324, table hypothesis | 1.440″ | 2.25018″ | 8.31241″ |
| 324, change | +0.190″ | +0.14542″ | +0.73107″ |

Each bend adds one leg along each of its axes. With θ = 22.5° and ΔA = 0.19″, the change is 2ΔA sin θ sideways and 2ΔA (1 + cos θ) forward. The straight connector cancels out. Total displacement is 0.74540″.

The angles come from the saved family parameters. A and HL come from embedded tables. The projections assume HL corresponds to the catalog socket depth and A to the stop. Revit can drive geometry with additional constraints. We have no regenerated 2″ solid measurements here. Matching table values alone cannot establish a molded shoulder, actual dry insertion or the outside profile. The solver, its 2.375″ pipe OD and all saved jobs are unchanged.

## Reproduce the extraction

Download each ZIP above, saving them as 321.zip and 324.zip. In a Python 3 virtual environment from the repository root, run

```sh
python3 -m pip install olefile==0.47
python3 scripts/read-elbow-bim.py 321.zip 324.zip > /tmp/elbows.json
diff -u docs/reach/bim.json /tmp/elbows.json
```

The script accepts only the two recorded RFA digests. It reads one compressed member per OLE partition, checks its gzip checksum, checks the exact column names and verifies each row label against ND. The angle is stored separately in radians. The output preserves POD/PID or POD1/PID1 as supplied. No clearance, wall thickness or pipe size is inferred from those columns.

## Check the physical datums in a native model

1. Open each family in Revit. In Family Types, use Manage Lookup Tables → Export as described in [Charlotte Pipe’s guide](https://www.charlottepipe.com/uploads/documents/technical/RVT-HOW-TO.pdf). Check ND = 2, HL and A against the table above.
2. Use a 2″ instance and verify Main Nominal Diameter after regeneration. Section through both connector axes. Extend the axes to intersect and measure along each axis from the intersection to the hub lip. Measure lip to stop separately if an actual shoulder is present. A connector origin may lie inside the socket.
3. If the solid omits the shoulder, mark that distance unknown. Even a modeled stop gives no dry insertion depth. Confirm critical dimensions with Charlotte Pipe for the exact 2″ ABS 324 before using the result for a cut.

## Measure the construction

Open `/?demo=bim` for the 324 comparison or `/?demo=bim&model=321` for the 45° check. The bench page also links to this view. Try a 4½″ cut, then 7¼″. The gap grows by 2¾″. The displacement between the two predicted outlets stays the same. A 1½″ cut is the zero-gap limit. The drawing shows theoretical axes and ignores body clearance.

Select a point or use **Inspect** for its coordinates. Forward is X, sideways is Y, and the inlet face center is (0, 0). The long ticks are hub faces and the short ticks are socket stops. **To stop** and **To face** are measured from the nearest theoretical axis intersection. Tick widths are symbols only. The input accepts inches as decimals or fractions such as `4 1/2`.

**Download DXF** includes both constructions regardless of the visible selection. In CAD, set units to inches. Isolate CATALOG or TABLE, then use endpoint snaps along the centerline. For the supplied example, measure 4.5″ between the two inner stops and 3″ between the inner faces. The difference is the sum of both insertions. Both layers coincide for 321.

![The 324 catalog and Revit table constructions on the same axes](bim.png)
