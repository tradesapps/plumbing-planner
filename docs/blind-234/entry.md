# How far does the tee need to move?

**Check the wall entry height before committing to a tee move.** In the
[original sink study](README.md), the owner suggested lowering the wall
entry about 3″. The frozen forecast considered three discrete actions.
This follow-up after disclosure keeps the original evidence intact.
All depths below are measured down from the old entry. All tee moves
are measured down from the old tee.

## Try it

Open `/entry.html` in the experimental build or use the self-contained
**Reach-sink-entry.html**. The left side of the drawing is the arm.
The right side is the tee. The dark mark on the lower scale shows the
current tee move. The shaded intervals show the moves that can accept
an entry, potentially a different one at each move.

1. **Fixed entry.** With the entry held at 3″, try the first tee mark.
   Reset, clear **Hold entry in the search**, and try the first mark again.
2. **Reuse a bore.** Compare **Try first mark** with **Try ±1/64″ placement**.
   The latter finds a pair that can stand a little placement error.
3. **Between marks.** Choose **Try continuous setting**. The model clears
   wood with only 0.000454″ to spare at the worst reading, misses the
   extra clearance and loses even that physical fit under placement error.
   This is a reason to remeasure, not a field recommendation.

## Keep the tee

Across the same 576 assumed sites, the fixed tee permits a 3″ entry move
in 68. Allowing any entry drop from 0 to 3″ finds 138. The additional 70
all use a shallower entry. With independent ±1/16″ errors on the arm and tee
heights, 125 sites have a single entry setting covering every reading.
These are grade screens on variants of one kitchen. The lengths, elevations
and wall conditions remain unmeasured.

For the reference 12″ arm and 24″ wall run, the arm starts ½″ below the
old opening. The old tee is also ½″ down. The entry needs at least ¾″
of lowering to receive the arm, yet the original tee allows none. With
the entry free, lowering the tee ¾″ just closes the gap. Holding the
entry at 3″ requires a 3″ tee move. Independent ±1/16″ endpoint error
raises the minimum with a free entry to ⅞″. These minima leave zero
reserve on at least one straight. A trap consuming more height changes them.

## Add a fixed opening

This **synthetic** second control puts a 2⅛″ level bore halfway along the
24″ straight in a 1½″ thick stud. Its center sits 1¼″ below the old entry.
The modeled pipe OD is 1.900″. The extra ⅛″ on diameter is a layout
preference. The bore does not appear in the source as a measured feature.
The pipe cannot turn inside it.

| Independent height error | Tee move keeping extra diameter | Pairs on 1/16″ marks with extra | Pairs clearing wood, including those with extra |
| --- | --- | ---: | ---: |
| None | 0.965845–1.283528″ | 7 | 26 |
| ±1/64″ | 0.997095–1.164787″ | 2 | 14 |
| ±1/32″ | No common setting | 0 | 10 |
| ±1/16″ | No common setting | 0 | 0 |

At ±1/16″ the pipe alone can still fit at a tee move of about
1.028331–1.043331″. This interval falls entirely between marks.
It misses the preferred clearance and has very little spare space.
A 1½″ tee move gives more fall but forces this straight too low for
the bore, even with exact readings. Another route may work.

## Can someone set it out?

Reading error applies to the heights of the arm, old tee and opening.
The separate placement test allows an additional ±1/64″ at each new
setting independently, including the tee. Holding the entry keeps that
one value fixed. The 0–3″ limits apply to the nominal marks.
For each pair the solver checks all placement corners as well as all
reading extremes. The same convexity argument below covers the interior.

At exact readings, the first pair with extra clearance lowers the tee
1″ and the entry 15/16″. Three of the seven pairs keep that clearance
through the placement test. The first of those lowers the tee 1 1/16″
and leaves the entry at 15/16″. With ±1/64″ reading error as well, both
remaining full-clearance mark pairs fail the placement test. That result
is limited to the marks. It does not exclude intermediate settings.

## How the ranges are obtained

The [planner](../../src/grade.ts) propagates the highest available elevation
forward through each straight. A backward pass carries the lowest elevation
that can still reach the receiver. Each interval is the projection for one
point. Heights at different points cannot be picked independently. Backtracking
from the receiver gives one compatible path. A pin has equal lower and upper
limits. Only the entry moves during each fixed-tee trial.

The [opening model](../../src/sink/window.ts) checks both faces. In the
vertical plane, a tilted pipe's apparent vertical radius is the pipe radius
times the square root of one plus the squared pitch. With zero horizontal
misalignment that axis gives the farthest edge. The center interpolates
linearly through the stud. Checking both faces suffices by convexity.
The sum of absolute center offset and projected radius is also convex
in endpoint and bore readings. Its maximum over independent error intervals
occurs at a corner. The same entry must work for all readings. In this step entry placement
itself is exact. The tee move adds to its uncertain original depth.

The centered stud and at least 12″ of wall run keep the change in center
depth larger than the change in projected radius when either end moves.
At a fixed tee, lowering the entry therefore helps the top edge and hurts
the bottom. Bisection gives both limits. For tee travel, the deepest
grade-compatible entry increases or remains fixed as the tee descends.
This makes the top edge reachable from one threshold onward. At that
threshold test the shallowest entry that clears the top. If constrained by
the arm or entry stop, keeping that entry while lowering the tee takes
space from the bottom. If constrained by the top, lowering the tee forces
a shallower entry, increasing pitch. The two face centers separate farther
and both projected radii grow. Thus bottom clearance cannot improve.
The constraints are convex, so feasible tee moves form one interval.
Bounds are numerical and rounded for display. Contact counts as zero gap.
Each offered mark is tested again with that actual tee setting.

## Reproduce

```sh
node_modules/.bin/vitest run tests/drain-grade.test.ts tests/sink-window.test.ts
node_modules/.bin/vite-node scripts/sink-window.ts | python3 -B scripts/sink_window_check.py
python3 -B scripts/check_blind_sink.py
npm run build
node scripts/package-entry.mjs /tmp/Reach-sink-entry.html
# With dist served on port 3000 and Playwright + Chromium installed
python3 -B scripts/sink_viewer_check.py http://localhost:3000/entry.html /tmp/Reach-sink-entry.html
```

The independent check uses squared edge distances and separate fall
inequalities. It covers 360 opening variants, 35,280 tee settings across
both clearance policies, 1,728,720 entry comparisons and 2,391 boundary
and midpoint replays. The independent script also verifies 1,618 qualifying
mark pairs and the 1,030 retaining their respective target under placement
error. The counts include both clearance policies and repeated controls.
Offline browser checks supply the packaged HTML in memory with the network
disconnected. Sampling corroborates the interval math. It cannot
validate missing site measurements, pitch in a molded fitting, socket
insertion, structural permission, venting, code compliance or access.
