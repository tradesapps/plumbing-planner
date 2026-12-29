# Two-bend reach study · #28

The input datum is the center of the first inlet **face**, at the origin, pointing down. World Z is up. All coordinates are inches. A roll rotates a dry joint around the entering pipe axis. No bend angle changes. This is a geometry study. It does not certify drainage, fit through framing, field tolerances or code compliance.

## Dimension audit

[Charlotte Pipe DC-DWV](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), updated April 7, 2026. Checked the 2-inch ABS rows and the extension lines of the original figures. Local reference SHA-256 80e0682c02b0b58de6ab75b32940f73a845cfd0e9ab52989fb8358f4195736fb. Verify critical dimensions with the manufacturer. Values below are catalog nominal.

|Printed page|Datum|Inches|
|---|---|---:|
|10, ABS hub C|Face to socket stop|0.750|
|32, 321 A|45° theoretical intersection to stop, each leg|1.500|
|33, 324 A|22.5° theoretical intersection to stop, each leg|0.500|
|57, 706 X A|Vertical inlet axis to horizontal outlet stop|6 19/32|
|57, 706 X B, C|Outlet axis and inlet stop above common low centerline|4.750, 2.250|

The hub end of A lines up with the inner shoulder. Treating A as the entire face leg and subtracting a depth derived from a coupling would erase the 324 leg. Face leg F = A + 0.75. For exposed pipe g, cut = g + 1.50 assuming full insertion. Between intersections D = 2F + g. The solver reports g as signed spare length above touching faces. Real hub exteriors, sweep radii, trap body and available installation movement are schematic. No allowance for assembly access is implied.

For a parallel pair with 3 inches showing, the cut is 4.5. For 321 the centers are 7.5 apart. At 45° the lateral offset is 7.5 / √2 = 5.30330 and axial drop is 4.5 + 5.30330 = 9.80330. For 324 they are 5.5 apart. The offset is 5.5 sin(π/8) = 2.10476 and drop is 2.5 + 5.5 cos(π/8) = 7.58134.

For the rigid 706 X the outlet face is 7.34375 out and 4.75 − 2.25 − 0.75 = 1.75 above the inlet face. A separate 1-inch visible joiner (2.5 cut) connects to the elbow inlet, 8.34375 out. The whole dry trap can rotate about the vertical inlet. The figure alone does not establish independent internal swivel geometry.

## Try it

Run `npm ci` then `npm run dev`. Open the root page. Orbit by dragging and use the wheel to zoom. The camera buttons refit the view. Try the following in a fresh profile.

1. Pick a teal dot. The orange ring and stem specify a point and axis. Solve, then pin the first elbow. With the second roll at zero the circular locus becomes a line of reachable points. Use **Change length → Solve connection**. The previous pose is blue. **Rotate 45° → Solve connection** should leave the accepted assembly untouched and report the miss.
2. Save and reload. Release the pin to change the first roll. Select **Roll × gap** to compare a set of rings. Every map shows a slice through the available parameters. Unvaried parameters stay fixed. The dots represent samples only. Numerical target entry uses absolute XYZ in inches plus a direction vector. The solver normalizes the vector.
3. Add the rigid trap. Sweep its rotation. Pinning the connector still leaves the second roll free. Recording a part as Installed holds the assembly from the inlet up through that part, including its incoming joint. The downstream outlet stays usable. **Correct** converts Installed to a pin after confirmation. Release that pin separately to allow movement.
4. A lock change saves the current assembly locally. Use **Save** for other edits. **Export** and **Open** operate on version 1 assembly JSON. When storage is unavailable, keep a file copy. Each part's position in the chain is its persistent ID. Replacing a session through Open cannot change an existing lock.

[Offset](reach/offset.png) · [Pinned overlay](reach/pinned.png) · [Roll × gap](reach/surface.png) · [Trap](reach/trap.png) · [Mobile](reach/mobile.png)

## Reproduce a placement without a browser

Run `npm run --silent reach -- examples/offset.json > offset-result.json` and open the result in a fresh workspace. For a manual comparison set the 45° pair to first roll 0°, second roll 0° and gap 3 in, pin the first elbow and solve Change length. The final pose is (0°, 0°, 6 in) with the first pin set. A command file accepts an optional exported session in `start`. The target is [x,y,z,dx,dy,dz]. Commands apply in order to an isolated copy. Replay can place, pin or solve. It cannot release a lock, correct an installation or write to browser storage.

## Inverse construction and checks

The solver works on the selected bend family. Strip off the two outer face legs along the given inlet and target axes. The vector between bend intersections determines the roll and the gap. Recover the second roll from the target direction in the intermediate frame. For a free trap heading, the fixed first leg and the bend-center distance form a triangle at the known bend angle. Its positive root gives that distance and up to two horizontal headings. Replay each candidate against the target. A sample grid never gates this calculation.

Run `npm test`. The twelve independent targets in tests/reach/reference.ts use axis rotations and a walk between socket stops, with no engine imports. Only the family, lock constraints and output point and direction enter the inverse solve. The test independently reconstructs returned poses. This exercises the equations against nominal data, not tolerances of manufactured parts. The map round-trips are separate internal consistency checks.
