# One wall, two rolled wyes

Run `python rolled.py` and `python -m unittest` in this folder with Python 3.10+.
Optional `python draw_roll.py` uses Matplotlib. The JSON includes the selected
coordinates, the passing angle pairs and example failures by first rejection.
Candidate counts include many similar layouts.

## Question and controls

Can two parallel 2-inch branches enter a graded 3-inch main with true 45° wyes
and 45° approach bends, within a 16-inch bay? The toilet must reach the wall
vent via the first tie (lavatory). The washer connects downstream. This wet
path is supplied as a design hypothesis. The search chooses the sides, independent
axial rotations, two tie locations and whether and how far to offset the second
line. The wall drops follow from those decisions. The design family assumes
two drops, a straight fixed main, parallel approaches and an upper vent header.
This tests geometry within that family, not autonomous wet-vent selection.

Inputs from the earlier reconstruction are in search.BATH. The wall ports
are approximate, including the 2-inch lavatory shift and the vent-only shower.
Joists are centered at 43 and 59 inches. At 96 inches from the wall, assume a
main depth of 5.70 below joist tops and a flat 2×4 with a 0.25 buffer at its
far edge. Grade is 1/48. Use 22.5° minimum *effective elevation* at both
ties as an experimental threshold from the old planner. This is not a code
interpretation. No new joist bores. Straight stud bores and plate passages
are assumed available. Structural checks are outstanding.

For a 45° wye on a main falling at grade g, let r be the axial rotation up
from the lateral direction. Looking upstream from the tie, the vertical
component of the unit branch is (g + sin r) / sqrt(2(1+g²)). That determines
the entry angle. A parallel feed at the same grade is higher than the main
at the same Y by L sin(r) sqrt(1+g²)/sqrt(2), where L is the distance to
the 45° elbow center. A graded sideways offset requires additional fall.
These equations bound the independent 0.1° searches. The checker recovers
angles from emitted vectors and checks actual segment grades, spacing, air
and drain paths, nonincident collisions and the blocking. Wall turns and
the toilet bend remain idealized, as do connected fitting bodies.

## What decided the result

* Fixed 0° and 30° fail entry. Fixed 33° and 45° run out of headroom with
  the default envelope. In the common-angle control, straight feeds without
  a lane change never pass at 0.1° steps over 0–90°.
* Dimensions transcribed from ../src/data/fittings.ts for ABS. A 601 wye
  plus a 321 elbow gives a minimum 6.15625-inch lead. Its 31.307° upper
  bound is below the 31.364° required even before offsetting.
  A street 323 inserted directly gives 5.9375 inches assuming the
  coupling-derived 0.84375-inch socket depth. Check actual insertion.
* With street elbows, the lavatory range sampled successfully is 31.4–32.6°
  and the washer range is 31.4–31.9°. The selected 31.4° pair uses the same
  lane at successive stations. Its permitted depth at the blocking is
  5.6664–5.7132 inches, before measurement and construction tolerances.
  Depth endpoints were tested immediately inside and outside.
* A 2.875-inch envelope models the entire 2-inch branch, including the wall
  turn. The main uses a 4-inch envelope near the branches and the 3.5-inch
  barrel at the blocking. At 33°, switching to a 2.682-inch branch envelope
  changes failure to success with street elbows. That lower bound uses the
  catalog socket bottom plus twice minimum wall. It is not a measured hub OD.
  Confirm actual fitting shape near the wall, seated lead length, and the
  main depth and board location before using these results in the field.

This is a rough spatial experiment. Traps, socket fit, exact sweeps, hub
interference within junctions, penetration sizing, vent grade, vent eligibility,
sizing and code compliance have not been resolved. No changes to the app or save.
