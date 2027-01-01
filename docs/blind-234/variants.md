# Forecasting changes to a bathroom layout

These are proposed centerline routes for judgment. They have no installed
answer. Keep the [sink forecast](prediction.md) and its [later grade
controls](entry.md) separate. The code constructs a specified layout for
each case and uses the same elevation handoff on each straight. It does
not search all fitting orders, design vents or predict a completion rate.

## Reproduce the public controls

From the experimental worktree, with project dependencies installed, run

```sh
node_modules/.bin/vite-node scripts/room-forecast.ts > /tmp/forecast.json
python3 -B scripts/check_rooms.py < /tmp/forecast.json
node_modules/.bin/vite-node scripts/crawl-forecast.ts
node_modules/.bin/vitest run tests/room-forecast.test.ts tests/room-crawl.test.ts tests/room-lanes.test.ts tests/drain-grade.test.ts
```

The first command produces three synthetic cases. An optional local file
argument prepends a compatible saved horizontal-main job. The adapter uses
authored dimensions and fixture kinds, ignoring saved routes. Keep the
input, resulting coordinates and drawings local. The second command
independently checks lengths, grade, spacing and the two faces of each
regular stud crossing. The crawl command accepts a separate local JSON
file in the shape of the sample in the script. The public samples use
invented dimensions.

All plan coordinates are in inches. X increases to the right, Z toward
the bottom of the plan, and Y increases above the floor datum. Each
nonvertical section loses its plan length divided by 48. Vertical drops
are reported as plumb. A deeper drop cannot rescue an uphill section.
Elevations are axis intersections except the named stop and face of the
shower trap. The water seal is outside the straight-run analysis. A wall
entry is given at both the center plane and the projected inside framing
face. Neither datum includes finish thickness.

## A sink-derived bathroom

The completed kitchen in #234 supplied neither a toilet nor a bathroom
outline. This proxy takes an assumed 12″ approach and a baseline 24″
lateral separation. It sets an arbitrary 18″ old wall entry and holds
the new trap at 17½″. A 3″ stack is an explicit change from the sink
control to accept the toilet. The room, outlets and stack heights are
hypotheses. The framing grid remains 16″ on center.

| Variant | Vanity wall / receiver Y | WC bend / receiver Y | Decision to inspect |
| --- | --- | --- | --- |
| Swap lateral positions | 17.250 / 17.250 | −13.301 / −14.000 | The WC runs under a joist. Allow at least 5.75″ below framing to the pipe underside plus space for fittings. Verify cabinet clearance. |
| Side wall | 17.215 / 10.014 | −5.203 / −5.500 | Take the branch around one corner through five regular stud positions. |
| Opposite wall | 17.215 / 8.111 | −5.203 / −5.500 | Two corners and ten regular stud positions. Check the backing and the low tie-in. |

The WC uses a reducing closet bend 329, two 321 bends on the swapped
path only, and a 400 sanitary tee. Each moved vanity uses two 321 bends
before its local 400 tee, a 304 long sweep after the drop, two 321s at
each corner and a 401 at the stack. The swapped vanity enters the 401
directly. Verify the space around the 3″ stack hubs. The trial stud
opening is 2 1/16″ for a 1.90″ outside diameter with a requested ⅛″
diametral allowance. Each bore is horizontal through a 1½″ stud. Allow
for both pitch across that width and the inclined pipe's elliptical
section. The remaining radial margin is only about 0.0029″. This is
especially sensitive to placement and does not authorize framing changes.

## Horizontal main and open crawl space

The horizontal-main template holds the wall entry height and grades the
WC back from the fixed main. For the swapped WC the return uses four
45° changes around an assumed open end. Each extra inch past the end
costs two inches of run. A header can remove this option entirely.
The side-wall route runs above the floor to a rear drop. The opposite
wall can use two turns and a direct drop. Both require a real rear wall
above the main. The plan comparison does not relocate other appliances
or check the rest of the room.

The independent crawl control gives each bathroom branch its own
rotated tee on a vertical stack. Its kitchen tee receives a 1½″ arm.
Below the floor, a 2″ shower trap feeds a 401, the 329 feeds a 400,
and the vanity enters a 2″ drop through a reducing 401 before a 304 and
a second 401. Proposed lower tee centers are 5″, 12″ and 19″ below the
joists. This is a trial arrangement. Further depth is needed below the
last center for a hub, access and the drain continuing toward ground.

The grid test uses the pipe radius plus a trial ¼″ radial reserve,
including a 4″ pipe stub for the WC. The permitted first joist positions
are the intersection of the complements of the excluded intervals,
repeated every 16″. A boundary is tangency at the trial reserve. The
test does not include flange rings, hangers, blocking or mandated edge
distances. In the public control the openings clear for offsets 0–4.75″
and 11.25–16″. At offset zero, two joist center planes separate the
shower from the stack and four separate each other bathroom branch.
A route confined between continuous full-depth joists without openings
or end access cannot cross those planes. Dropping below them removes
that particular obstruction. Always check available depth and beams.

## Fitting and field limits

See Charlotte Pipe [DC-DWV](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf),
April 2026, ABS pp. 29, 32, 35–37, 48, 52 and 57. For the printed 400
use A on the side and lower run. For the 3 × 3 × 1½ reducing 401 use
printed A = 2½″ along the branch. The existing shared catalog assigns
2⅝″ to the branch, the value in column B. This comparison uses the
drawing locally and leaves the shared catalog untouched. For the 502
use the 4¾″ horizontal branch projection A before rotating upright.
The [706X](../shower.md) has separate stop and face datums.

The face gaps omit unmodeled terminal connections. Straights at
¼″ per foot and plumb drops need an axis correction of 1.19349° versus
a square turn. Matching plan bearings alone does not prove that the
molded axes, seated lengths or fittings will work. No joint deflection
has been granted. Verify vent paths, fixture spacing, drop depth,
socket pitch, structural protection, cleanouts and assembly access.
