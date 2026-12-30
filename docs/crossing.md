# Are these openings compatible with a falling drain?

Open `/crossing.html`. Compare **Recorded heights** with **What if graded?**, inspect the outside joists in **Bore**, and switch between the bare outside diameter and the additional diameter allowance. The proposal changes the height of the opening centers in a separate mathematical trial. It never moves the original holes or suggests permission to cut framing.

The default three-gate control is a reduced example of a specific issue in the saved bathroom. Use **Load a saved job** to check the actual input. The file is read locally. The input adapter reads only the authored job, discards saved geometry and does not infer missing holes. It supports a floor shower, perpendicular solid joists, aligned horizontal openings and a horizontal main following the bay. A member number locates the opening across the wall. The vertical coordinate uses the joist top. The support for decimals and feet/inches follows the legacy project conventions. Only members between the two fixture and main axes enter the crossing trial.

## A necessary condition independent of fitting count

Assume a 2″ drain must pass in order through all these openings, with plain rigid pipe in the wood and at least the selected fall per horizontal foot throughout the intervening run. The two end heights are free, giving the pipe every advantage. Exclude the trap itself, a pump, a different bay, a route above or below the members and any new opening. These are conditions of the calculation. The site record alone does not establish that every possible route has those conditions.

Let s be distance across the joists, d depth positive downward, g fall in inches per inch, D hole diameter, w member thickness and P nominal OD plus any requested extra diameter. At each center plane give the pipe a depth range of d ± (D − P)/2. This is generous even for an angled pipe. For any pair i before j the maximum available drop must reach g(sⱼ − sᵢ). Turns can only lengthen horizontal travel. Reject only if outward bounds on these numbers are disjoint. Allow independent center errors in the most favorable directions, never two opposing errors on one hole.

For full horizontal cylinders the stronger check uses the upstream entry face and downstream exit face, adding w to the distance. The vertical half-height of the pipe section at each face is at least P√(1+g²)/2. A straight pipe with no sideways component and grade exactly g attains that bound. For one constant slope, intersect all permitted inlet depth intervals. If disjoint, the red comparison pipe balances the worst end overlaps. That drawing alone cannot exclude more complicated paths.

## Reduced control

Three Ø2½″ openings, level centers, 16″ spacing. Charlotte DC-DWV p. 7 nominal OD 2⅜″. With a ¼″/ft minimum, the required drop across 32″ is ⅔″. Available drop at most ⅛″. Deficit 13/24″. Even two adjacent openings would miss by 5/24″. Across both wood faces the outer pair miss by about 0.57343″. The nearest straight-pipe hypothesis needs opposing height differences of about 0.28672″ per outside center. Changing the common datum or subfloor height cannot close this relative gap.

| Assumption | What follows |
| --- | --- |
| ±⅛″ independent center errors | The center-plane deficit is still at least 7/24″. |
| ±5/16″ independent center errors | The recorded heights still miss. The range permits a different placement that could fit. |
| Centers exactly follow grade, pipe only | Nominal radial room is 0.04662″ per bore. |
| Centers follow grade, extra ⅛″ diameter | Horizontal bores remain about 0.03179″ short in diameter even with ideal heights. |

The project report describes a large drain following a joist bay in the photographed section. It does not verify this multi-joist shower crossing. No measurement was inferred from a photograph. Check whether the entered hole elevations share a datum, whether the bores are truly horizontal and which route the shower actually took. This test makes no structural, vent, installation or code determination.

## Reproduce

- `node_modules/.bin/vite-node scripts/pass.ts /path/to/saved-job.json` prints a reduced profile and six variants. The prior source is the authored job in the December 8 fixture on commit 12ebe9b. No prior route or verdict enters the calculation.
- `npx vitest run tests/pass` checks member indexing, error bounds, a restrictive intermediate opening, common height shifts, contact and a separated case where the straight pipe misses but rejection is unwarranted.
- `python3 scripts/pass_viewer_check.py http://localhost:3000/crossing.html` exercises the release UI at desktop and phone widths. An optional second argument loads the original saved example locally.
