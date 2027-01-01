# A deeper sink and an existing wall drain

**Partial match.** The owner lowered the wall connection and the sanitary
tee on the left. The fitting sequence is unverified. The assumed reducing
tee looks doubtful. This case cannot establish an exact rigid fit or
validate a general “no route” result.

| Recorded before disclosure | Completed work | Score |
| --- | --- | --- |
| Lower the cabinet wall entry | The owner shows the new connection below the old one. | Match |
| Run left and connect lower on the vertical drain | The arm runs left inside the cabinet. From behind the wall the arm enters the tee from the viewer’s left, consistent with the reversed viewpoint. The owner confirms lowering the tee about 3″. | Matches the overall path. The middle is concealed. |
| Use two 45° turns and a sanitary tee | The sanitary tee is documented. The cabinet view does not resolve two separate 45° fittings. | Tee type matches. Elbow sequence unknown. |
| Assume a 1½″ drain into a 2″ stack | Apparent diameters are similar. No reliable nominal size or part number is shown. | Likely size mismatch, unconfirmed |
| Reproduce the installation with rigid fittings | No surveyed endpoints, axes, hole dimensions or socket depths. | Unscorable |

## What was blind?

The [original post](https://diy.stackexchange.com/q/109831) already
suggested a 3″ change and a tee to the left. The owner had not checked
the final installed height. Predicting 3″ earns no independent credit.
We used the original dated revision, not the live page. Its proposed
connection, the old photo and the existence of a later owner report
were known. The specific outcome and both solution photos were withheld.
The [forecast and scoring](prediction.md) and [output](prediction.json)
were pushed in [812a542](https://github.com/tradesapps/plumbing-planner/commit/812a54299038043206ed4c195a252f25d20198a4)
and [recorded on the issue](https://github.com/tradesapps/plumbing-planner/issues/234#issuecomment-8233093726)
before reading the answer.

The [March 22 answer](https://diy.stackexchange.com/a/110737) describes
installing the new sink and disposal and gaining access through the back
of the wall. The [cabinet views](https://i.sstatic.net/w8JWB.jpg) show
the initial conflict and completed trap. The [rear views](https://i.sstatic.net/wj4YA.jpg)
show the old and new tee and an upper coupling. Both sets belong to this
installation. No claim is made about code approval or long-term performance.

Source and photographs by [dpollitt](https://diy.stackexchange.com/users/2513/dpollitt),
Home Improvement Stack Exchange, March 2017, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
This is an independent analysis. No owner photo is stored in the repository.

## Why about 1″ needed and 3″ installed can both make sense

The owner estimated after installation that about 1″ would have been
enough. That is not a measured minimum. With the original ½″ deficit,
lowering the entry 1″ leaves ½″ of head before the trap connection and
grade are accounted for. At ¼″/ft a 12″ arm uses ¼″. That leaves only
¼″ for other vertical losses. Lowering 3″ leaves 2¼″ instead. The actual
arm length and disposal-to-trap height change are unknown.

The more useful constraint lies farther downstream. For a fixed path,
each inch the entry comes down takes an inch of fall away inside the wall.
If the tee stays fixed and the old run had only the target slope, lowering
the entry by 3″ puts that leg 3″ short. Lowering the tee by the same
amount restores the original slope. A steeper original line, a nearer
connection, a changed appliance or a different route could change the
outcome. We cannot infer that opening the rear was the only solution.

## A check on the assumed reducing tee

Only after disclosure, compare the visible bare pipes adjacent to the tee
on the right half of the rear image. The planner's proposed 1½″ branch
and 2″ stack imply an outside-diameter ratio of 1.900 / 2.375 = 0.80.
Using four brightness cutoffs, the median apparent branch width is
173–175 pixels. The stack is about 180 above and 165–166 below. The
two sets of ratios span 0.961–1.055, closer to 1 than to 0.80. This
makes equal sizes plausible. A reducing connection would require
roughly 20–32% differential image scale or comparable measurement error.
Perspective, shadows and unknown product dimensions prevent a definitive
identification. The ratio is a diagnostic, not a scale for measuring
the height shift, grade or holes.

## After the reveal • how the frozen planner missed a rise

In the frozen planner, `slopeBudgets` totals the horizontal projections and
elevation changes on a drain run. The `dwv.slope` rule tests this
aggregate. Downhill travel at the start can conceal a section that
goes uphill. The blind forecast already evaluated the two legs
separately. No evidence suggests the homeowner installed an uphill run.

After disclosure, we [replayed the original scenarios](https://github.com/tradesapps/plumbing-planner/blob/4c5ddd3e5d98dc81082e20de8cc3d45fdecd276e/scripts/blind-sink-grade.ts)
as single polylines and as pairs of runs. Every row uses the same inputs
in both calls. Compare grade only. A single horizontal quarter bend can
also fail the separate fitting check.

| Change | Separate legs pass | Frozen whole-run passes | Hidden grade misses | Of those, uphill |
| --- | ---: | ---: | ---: | ---: |
| Neither | 0 | 156 | 156 | 156 |
| Entry only | 68 | 156 | 88 | 60 |
| Both | 408 | 500 | 92 | 74 |
| Total | 476 | 812 | 336 | 290 |

With a 12″ front arm, 24″ in the wall, the outlet ½″ low, zero height
spent before the arm and the old branch at 1″/ft, lowering only the
entry 3″ gives a 2½″ fall followed by a 1″ rise. The overall drop is
1½″ over 36″, passing the ¾″ requirement even though the last leg rises.

**A separate fitting flag does not reliably catch it.** In a diagnostic
control keep the same endpoints and final axis, free the incoming bearing,
and replace the single turn with two exact 45° changes. Project the start
onto the final axis and trim 4″ off each straight at that intersection.
The two 45° fitting checks, reducing tee direction and aggregate slope
all pass. The last leg rises 0.829145″ over 19.899482″ in plan. Its
grade deficit is 1.243718″. This control tests the planner’s direction
and slope rules only. It makes no claim about framing, exact socket
positions or the physical job. The Python verifier independently
recomputes every surplus and checks the angles by the cosine rule.

## Follow-up • pass the elevation range through each straight

**The blind forecast is unchanged.** Its original inputs already fixed the
wall entry between two separately modeled legs. The current planner reproduces
the [recorded JSON](prediction.json) byte for byte. Lowering the wall entry
and the tee remains the forecast. The elbow sequence is still unknown.

The [routing calculation](../../src/grade.ts) works in inches, positive up.
For each straight it subtracts the minimum fall from the highest reachable
upstream elevation, then intersects that ceiling with the next point's
allowed range. At ¼″/ft the subtraction is the horizontal run divided by 48.
The lower limit comes from the next point, since more fall is allowed.
An empty intersection stops the route immediately. A fixed point passes
its exact elevation onward, so the next section cannot borrow earlier fall.

Generated bends can move vertically. Starting at the fixed receiver, the
planner chooses heights within the propagated ranges that preserve enough
fall downstream. Authored points stay fixed. A failed manual path remains
visible for diagnosis and cannot be recommended. The routing minimum is
¼″/ft or a steeper requested grade. The independent profile rules retain
their own thresholds and rounding, and now see the lowest straight slope.
The slope budget identifies the first blocked section. Its totals still
describe the run and do not decide whether the path is reachable.

In the two-45° control, section 3 starts at −2.829145″ and needs 0.414573″
of fall. The receiver can be no higher than −3.243718″. Its fixed −2″
elevation is 1.243718″ too high. The route and slope rule both fail,
while all three fitting directions still pass. Across the 1,728 scenarios,
the combined paths now agree with the separate legs in every case. Passes
drop from 812 to 476. Of the 336 removed, 290 had a rise and 46 fell
short without rising. These are variations of one site, not field outcomes.

## Try the entry heights

[Sink to stack](entry.md) uses the same grade inputs to find intermediate
entry heights. Compare an installed pipe, an adjustable entry and a
hypothetical stud opening. This exploration happened after disclosure and
does not change the blind score.

## Reproduction and limits

From this branch with its dependencies installed, run
`python3 -B scripts/check_blind_sink.py`. The check confirms the source
at prediction and disclosure against the frozen commit, compares current
JSON with the recorded bytes, reproduces the original counts independently
and checks each first blocked section and its shortfall, the reference
endpoint coordinates, grades and plan turns. These are
1,728 comparisons of assumptions on **one** kitchen. They give no
estimate of a success rate on other kitchens.

For the optional source checks add a directory argument containing
`PostHistory.xml` and `Posts.xml` from the [archived dump](prediction.md)
and the three unmodified JPEGs. Use [before109831.jpg](https://i.sstatic.net/DxeaD.jpg),
`w8JWB.jpg` and `wj4YA.jpg`. Pillow is required for pixel widths.
The script checks the two source record hashes, authorship, chronology,
all photo hashes, and reports width ratios from explicit sample regions.
Later archive versions may have different formatting or content.

**Next test.** Ask an independent person with a completed job to provide
two measured points on each fixed pipe, pipe sizes, both ends of each
bore, available access and measurement precision. Withhold the installed
path, fitting list and photos. A solver-only trial can then compare exact
cuts, directions and clearance against a known installation. Preserve
open results when the search or site description is incomplete.
