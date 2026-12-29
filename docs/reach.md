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
