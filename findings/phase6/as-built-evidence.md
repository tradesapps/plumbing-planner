# Photo evidence and estimated as-built trial

This folder contains two different kinds of evidence:

- `39D602A1-8165-49AE-A7BD-E5B6D5DD7EC0_1_201_a.heic` (dry-fit top view): Thomas identified this as the loose between-joist drain assembly before it was put up. It shows a floor-drain fitting, several connected branches, and a larger run leaving the cluster. There is no scale, fixture labeling, framing reference, or elevation.
- `DBE0FED2-9935-49EF-9EEB-5FD9F75AAC8B_1_201_a.heic` (wall view): it shows the wall framing and low horizontal drain runs through the stud wall. Thomas confirmed the studs and joists are 16 inches on center and that the wall was modified for a recessed medicine cabinet, avoiding a stud centered over the vanity.

The two photos support a qualitative layout: wall drains run low through studs; the shower/fixture assembly runs alongside the main and jogs into it later through angled fittings. They do not give the fitting centers, exact hole bores, elevations, slopes, or a definite mapping from each pictured open branch to a fixture.

A separate, explicitly estimated topology trial is now in `as-built-estimated-route.json`. It uses measured fixture outlets, measured baseline framing with 16-inch spacing, the fixed main `(54,-6,72)` to `(54,-9,216)`, the shower, and only a 2-inch toilet air branch. It does not copy any coordinates from search candidate 1835. Its independent check output is in `as-built-estimated-route-report.json`, with top/side drawings beside it. The trial is a hypothesis for review, not a claim that these are the installed centerlines.

Every invented position is marked under the JSON `estimates` object. The main assumptions are:

- Estimated main junction stations: wc at `(54,-6.375,90)`, shower at `(54,-7,120)`, washer at `(54,-7.167,128)`, and lavatory at `(54,-7.417,140)`. These were chosen to represent later angled joins within the modeled floor.
- Estimated shower route after its measured floor outlet `(96,0,30)`: drop to `(96,-3,30)`, then `(82,-4.5,75)`, then a parallel-to-main segment from `(66,-5.3,82)` through `(66,-5.52,92)` to `(66,-5.71,101)`, then an angled jog to the shower wye. That topology is inferred from the dry-fit photo; the coordinates are not measured.
- Estimated wall drain routes: low horizontal segments near y=11 inches through the stud wall, then a vertical drop near x=54 through the bottom plate and an estimated floor route to the main. These do not encode actual bore centers or diameters.
- Estimated local vanity/medicine-cabinet framing: the medicine cabinet is above the vanity centerline at x=64, and Thomas says the wall was changed so no stud is centered there. This trial replaces that baseline stud with studs centered at x=56 and x=72, creating a 14.5-inch clear opening. The 16-inch general spacing is confirmed; these two local center positions and the opening width are estimates.
- Estimated vent takeoffs and stack tee elevations: wc/shower/washer/lavatory tee elevations 51/56/61/66 inches. The outlet/takeoff coordinates, vent rises, elbows, and fitting bodies are estimates.

Missing measurements that would let Thomas correct the trial: exact main junction and fitting center locations; the shower trap and angled-jog centers; exact low wall pipe centerlines and the stud-bore diameters/positions; the local vanity opening stud centers and header/cripple geometry; vent takeoff and header elevations; and which visible top-view branch corresponds to each fixture. No missing position is filled from candidate 1835.
