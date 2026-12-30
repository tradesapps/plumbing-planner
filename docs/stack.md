# ABS branch dimensions and fixed cuts

## What is observed and what is a control

The project record identifies a central 2″ stack with a lower washer connection on the left and a higher vanity connection on the right. It describes the intervening segment as carrying waste and serving a wet-vent function. That function and the observed order are separate from whether a particular configuration is permitted. Neither the photo nor an earlier plan establishes precise hub positions, slope, connector orientation or the complete as-built cut list.

This test uses two same-size 2″ ABS sanitary tees (400) and a 2″ 706X trap. Those are explicit trial choices. No substitution of 400 dimensions for a 401 reducing tee is allowed. Do not assume the photographed installation has exactly these components or two 2″ entering arms. The lower arm is approximately 30″ from the trap outlet region to the stack. The trap outlet axis at the inlet centerline is assigned 7″ elevation for the control. The reference for the approximate trap measurement in the project record is unconfirmed.

## Reproduce the comparison

Use [Charlotte Pipe DC-DWV, April 2026](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf). Part numbers below link to the manufacturer's BIM library. [Lookup rows, source files, credited authors and SHA-256 digests](../src/stack/bim.json). Measurements in inches. A row is evidence about a Revit family table. Its values may differ from dimensions or connector angles of a generated solid or field part.

| ABS fitting | Catalog reference | Catalog | Revit | Interpretation |
| --- | --- | --- | --- | --- |
| [300 · 2″](https://charlottepipe.archbase.io/products/0be9abb5-9846-4421-a4a7-a66d754e5eb6) | pp. 26, 10 | A 2.25, C 0.75 | A 2.25, Hub Length 1.375 | Hub Length is **not** safe to use as socket depth. Only compare A. |
| [304 · 2″](https://charlottepipe.archbase.io/products/32e332f9-915e-4503-b4ae-7c0a111d86b7) | p. 29 | A 3.25 | A 3.25 | Same nominal setback. |
| [400 · 2″](https://charlottepipe.archbase.io/products/11ad763f-deeb-43a9-a570-fb887d4e9468) | p. 36 | A 2.3125, B 3.59375 | A 2.31, B 3.69 | B differs by 0.09625. The print shows A on both branch and lower run. |
| [600 · 2″](https://charlottepipe.archbase.io/products/a56fb8be-a020-4c1e-8a07-e3736276ff74) | p. 51 | A 5, B 1.375, C 3.625 | A 5, B 1.38, C 3.63 | Difference consistent with rounding. |
| [601 · 3 × 3 × 2](https://charlottepipe.archbase.io/products/0c705438-6ce9-4e73-84bc-c4dc5756c4ea) | p. 52 | A 5, B .8125, C 4.65625 | A 5, B .88, C 4.63 | Keep these three changes together for the comparison. |
| [706X · 2″](https://charlottepipe.archbase.io/products/4b76fc43-f85d-4ee4-b990-71dba48919f6) | p. 57 | A 6.59375, B−C 2.50 | A 6.81, B−C 2.50 | See [trap extraction](shower.md#catalog-vs-revit) for the earlier evidence. |

The saved ABS-400 table names SMARTBIM, LLC as object creator and Charlotte Pipe and Foundry as manufacturer. It was updated August 26, 2019. Its B value is near the printed **PVC** value 3.6875. The reason is unknown. Do not silently change material or average the numbers. Reed Construction Data is the credited author for the 300 family. The official sources still leave the precise definition of some fields and the as-molded axes unresolved.

Download the first five manufacturer Revit archives as 300.zip, 304.zip, 400.zip, 600.zip and 601.zip. In a Python environment with olefile 0.47 run

```sh
python3 scripts/read-stack-bim.py /path/to/zips | diff -u src/stack/bim.json -
```

The extractor reads only the recorded revisions. It checks the family identity, the table column order and units, numeric sizes and row boundaries. The family table POD and PID are retained as source fields only. Pipe OD comes from the pipe dimensions in the catalog.

## A falsifiable first connection

The nominal stack stands at X = 36, spanning Y = −6 to 68. The washer trap datum is at (0, 7). The opposite free inlet is at (68, 24). Use the same slope for an arm and both of its mating axes. Stops are measured along those axes. At ¼″ per foot the lower tee center is at 6.25″ and the upper center at 23⅓″. The vertical link is the separation minus the upper outlet A and the lower inlet B−A. Revit-row substitution therefore shortens the link by 0.09625″ and the washer run by 0.21375″. Replaying the original cuts against the other dimensions misses. A held link fixes **both** cut endpoints. A matching length by itself is insufficient.

A level trap outlet and level tee side make a level direct arm, which fails minimum fall. Giving just one end a pitch makes the axes disagree. Giving both matching pitches is a conditional trial with rigid connections. It does not authorize tilting a socket or establish what is molded into a tee. The model assumes catalog stops are axial distances under each pitch hypothesis. Recheck actual port frames and setbacks before treating cuts as instructions.

Run `npx vitest run tests/stack` for endpoint recovery, mismatched pitches, stacked length and source substitution.

## Upright access on the washer arm

The test assembly inserts a 600 wye and 321 eighth bend (2″ A = 1.50″, [catalog and BIM](reach/bim.md)). A two-inch connector leaves ½″ between lips. The access opening terminates at a free stub, with no adapter, plug or access-space claim. The wye and bend stay in the wall plane. Their combined direction is perpendicular to the washer arm. So even with perfectly aligned sockets a ¼″/ft drain pitch makes the access stub lean by 1.19349° from vertical. Requiring exact plumb rules out this arrangement. Other rolls and combinations remain untested.

Four 1½″ thick studs have 2⅝″ horizontal bores aligned to the control grade at mid-thickness. Evaluate both faces including the enlarged projected section of the inclined pipe. Keep model contact separate from missing 1/16″ of requested radial room. Inside the first full bay, the entire assembly translates along the arm as a single unit. Intersect the permissible X positions from projecting the hubs and riser onto the wall axis with the shortest upstream and downstream exposed lengths. Use a provisional 1½″ sweep radius around fittings. This is an assumed keep-out zone. Its conflict alone cannot establish a physical clash. The screen does not check structural rules, shields or approval to bore.

The arm has two cut pieces after adding the wye. Replaying the run adds the full wye length once. Rebuild the branch from its own cuts and the two 45° turns. A retained piece fixes both pipe stops. Recover the wye position from a moving endpoint where possible and then verify both ends. A retained stack link leaves the wye free to move.

## Try it

Open `/stack.html`. Pick **Hold pipe** while the stack link is highlighted. Move the wye, switch from the catalog to the Revit table and inspect the two endpoint errors. Move the stack to 34″ to see gold at the original location and the incompatible trial in coral. Release the hold before trying a new installation. This is a planning pin, never a request to physically unglue a part.

![Washer cleanout and two stack connections](stack-control.jpg)

Reset and lift the second bore by 1/16″, then ⅛″. At the reference pitch, the pipe passes in the first trial but misses the radial reserve. The second trial intersects wood. Select a cut row to repeat the hold experiment on the diagonal connector. Only that pipe is held. The opaque parts are inferred from the selected stops.

Green marks under stack choices meet the trial criteria. Amber marks miss the requested radial allowance. Gray marks indicate a fitting profile question. Red marks are blocked by a specific modeled constraint. Nominal counts cover five selected stations only. Changing station also moves the free top and bottom terminals. No floor entry or high vent connection is solved on this page.

Reproduce production interactions with `python3 scripts/stack_viewer_check.py http://localhost:3000/stack.html`. The export records actual pin endpoints, trial positions, dimensions, bore readings and local checks for a second calculation.
