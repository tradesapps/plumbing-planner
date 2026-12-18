# Rough network discovery

See [the continuous wall study](WALL.md) for the confirmed shared drop, unpinned crossover, rule conflicts and next measurements. See [the design checkpoint](CHECKPOINT.md) for the Grok plan, application baseline, variant results, agent workflow and next experiment.

Reconstruction from the shared discussion, independent of both production routers and the unavailable 0ce4ba0. From this directory run `python search.py`, `python -m unittest` and optionally `python draw.py` (requires Matplotlib). Python 3.10+. No changes to the application or saved job.

The [generic topology increment](GENERIC.md) explores drain and vent trees for arbitrary fixture lists. The [spatial bridge report](SPATIAL.md) shows which of those trees the current two-port wall model can interpret and which topology it fails to realize. Run its checks and studies from this directory with `python -m unittest`, `python topology_study.py` and `python spatial_search.py`.

## Scope

All coordinates in inches. The hand-transcribed BATH ports assume wall entries at X 24 and 66 (lavatory shifted from 64), both at Z 24. Assume the external shower vent at X 70 and the upper stack at X 52. Shower drainage is elsewhere. Floor inlet and existing main are fixed at X 54, Y 16 and 72 respectively. Main Z is −5.25. Stud centers every 16. Joists are 1.5 by 9.25. No joist penetrations. Horizontal stud bores and plate passages are assumed available without structural checks. No traps, fitting bodies, takeoffs, sizing checks or code validation.

## Decisions and limits

Search a bounded family of layouts in one bay. Each wall port chooses a half-inch drop position in left-to-right order. Equal positions merge. Search whole-inch collector positions, branch order and a straight or laterally shifted floor vent return. A drop aligned with the floor inlet instead connects to its foot and supplies the air path in reverse. This is a wet-vent hypothesis only. All alternatives assume a common upper header, predetermined tie stations 14 inches apart and one floor inlet. This is partial topology discovery. A miss does not establish infeasibility outside this family.

verify.py checks directed gravity paths (1/48 minimum), air reachability, simplified framing and segment separation. Incident segments share an ideal junction. Header subdivisions are one pipe. Gap is minimum checked nonincident pipe or lateral framing clearance, excluding fitting space. Results rank by gap capped at one inch then length within each category. JSON includes run coordinates, counts by first rejection, runtime, one reject per reason and best per category. Counts include related variants. Mirroring compares pass counts and category scores. Drawings are schematic projections, with line widths illustrative. Wall and floor views separate pipes at the floor boundary.

For 19.2 at −5 the joist center at 52.6 leaves only 0.65 inches from the fixed centerline to the wood face for a 1.75 inch radius. No change of downstream branch order can solve that overlap. Check the field datum before changing the fixed ports.

## Provisional blocking sensitivity

Run `python blocking.py`. Distances are inches from the wall. The saved drain start and the board station are independent. The earlier thomas-job-real fixture suggests a flat 1.5 by 3.5 obstruction inside the joist depth. Its 0.25 inch buffer is a modeling preference, not a verified field measurement or code rule. The December bathroom save has no such obstacle. Test a straight 3.5 OD barrel extending through the board at 1/48 slope. The far edge governs. Results report the network search before this additional clearance filter. For an earlier board, use the straight collector cases only because offsets could change local grade. Fittings and beyond-board obstructions remain unmodeled.

See [the crossover study](CROSSING.md) for the separate drain and dry vent below the wall, paired offsets and conditional choices.
