# When can an empty search rule out a route?

**Use the planner to compare arrangements. Keep a general “no route” verdict
disabled.** A plumber can change a fitting, rotate a loose assembly, use a
different path or measure a real socket differently. Each can change the
answer. A specific physical bound can be useful even while the rest is open.

## Try the evidence

Open **Reach-two-cuts.html**. Select A22. A change of 0.013456″ looks tiny.
After rounding the two connectors to 1/16″ marks, no combination of the
three listed hub elbows can close the route in three bends. Select
**Original** to restore the exact solution. In C18, a larger error is
recoverable before cutting. Select **Next marks**. The second connector
changes from 2 13/16″ to 2¾″. A05 shows hub contact without a gap.

Open **Reach-walkthrough.html**. Compare **1° steps** and **Guided** at
A05. Then try the shortcuts for A14, A17, B26 and B05. In B26 select
**Return to one setup** and **Preview 11/64″ between hubs**. That option
retains the installed drop but misses the ¼″ preference by up to 0.0741″.
The exception cannot be exported as a clear layout. In the wall chapter,
hold the two pipes, reduce added depth to 1.571″ and release only the vent.
An intermediate cut works where the displayed tape marks miss.

The drawings use synthetic geometry. The two self-contained HTML files
require a browser with WebGL. The online paths are `/transfer.html` and
`/tour.html`.

## What changed the answer?

| Fixed conditions | Observation | What the result covers |
| --- | --- | --- |
| Same 108 synthetic targets, elbow order hidden | Three 45° bends recovered 27. Adding 22½° recovered 49. Adding 60° as well recovered 108. | Three catalog hub bends below the deck. 52 separate orders still reached the work limit. |
| Same sites, two connector lengths fixed to the nearest 1/16″ | 69 clear, 28 contact only, 11 excluded across all 27 triples | Instantaneous geometry under the given profiles. Contact needs verification. |
| Same 125 wall cases, both pipes installed | 20 full choices. Releasing just the vent gave 36 on marks and 64 with subdivision. | The remaining 36 allowance misses and 25 exclusions have different consequences. |
| Three level 2½″ bores at 16″ intervals with 2⅜″ pipe | ⅔″ fall needed across 32″. At most ⅛″ available at the two outer center planes. | Short by 13/24″ at ¼″ per foot through those openings in order. The bound survives extra bends. A bypass is a separate question. |

The small deficit at one opening is a lower bound for one constraint.
It cannot be added as joint play or waved through as a grade tolerance.
The bore calculation assumes the entered geometry. No framing change,
drainage use or venting arrangement has been approved.

## Next validation

Choose several completed installations unknown to the solver, including
one offset that goes past its destination, one tightly constrained drop and
one shared wall. Keep the actual route hidden. Record the two ends of
each fixed pipe, directions, opening faces, obstructions, actual part
numbers, reading precision and any owner preferences. Where available,
use manufacturer CAD for connector frames and body geometry. Keep
published dimensions, CAD and measured values distinct.

Freeze the inputs and search limits. Have the planner return rigid
placements, labeled exceptions, scoped exclusions or open searches.
Reveal the installation only after recording that result. Compare the
output to the installed path, including a plausible order of assembly and
clear access to seat each joint. An existing installation establishes a
geometry example. Check code compliance separately. If a feasible route
within the stated assumptions was excluded, withdraw that exclusion
until the discrepancy is explained and covered by a regression test.
Track missing parts, missing measurements, model mismatch, search misses
and time limits separately.

For reproducible controls see [return trials](../tests/triple/returns/README.md),
[pinned walls](../tests/pass/pins/README.md), [crossings](crossing.md)
and the [walkthrough](walkthrough.md).
