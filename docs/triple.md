# Keep the existing hole

Start with the [wall-to-floor control](landing.md), stack X = 36, a 2⅝″ opening at X = 36 through both plate and subfloor, and the same receiving point and direction. The two 45° bands miss even the physical range [35.875, 36.125]. Can a third bend rescue it?

## Three 45° bends

**Excluded in the declared family.** Keep all three ABS 321 bends below the deck. The horizontal receiving pipe is graded ¼″/ft. Each intervening straight must drain at least that steeply. Allow every first roll, either direction around either bend, continuous cut lengths, and every stack location within the bore's plain-pipe clearance. Requiring the full first inlet hub below the deck and 4½″ minimum distances between successive corners suffices to exclude this case, together with the end and grade constraints. No assumed hub outside radius or arbitrary maximum cut is needed.

The [outer test](../src/triple/audit.ts) splits the first roll into closed intervals. The parameter t = tan(θ/2) ranges over [−1,1] on each of two half-circles, reflecting the forward component for the second. Rational functions enclose all first directions u. For the second direction v and fixed unit outlet w, solve

    u · v = v · w = c = √(1/2)
    k = u · w
    v = c (u + w) / (1 + k) ± (u × w) √((1 − 2c² / (1+k)) / (1 − k²))

Retain both signs. Near an uncertain denominator split further or report open. Eliminate the final straight with the Z endpoint, then the drop with Y. For the two remaining center distances d and e, require the two minimum lengths, final hub room along Z, first hub below deck, and X travel into the required interval. Include the maximum allowed Y component for drainage. Relax each linear inequality by using its lowest coefficient bounds and highest right-hand side, valid since both lengths are nonnegative. Exact integer elimination of e and d detects an empty intersection even when this relaxation gives the route extra space.

The test reuses outward-rounded integer intervals for all arithmetic including square roots. It covers the fixed position and the whole bare-pipe range in 22 boxes (12 terminal exclusions, maximum depth 5). Incomplete coverage returns open or budget, never an exclusion. No classification extends to a different fitting, a different first hub position relative to the deck or an alternative receiving point.

Run `npx vitest run tests/triple`. A separate construction rotates the three joints and then turns the final heading into the bay. The test retained all 380 boundary examples including their reflections. Those are mathematical controls for the necessary conditions only. Some can still fail other site checks.

## Same stack, same hole, different fittings

Open `/landing.html?case=fixed`. Switch between **Two 45s**, **Three 45s** and **More bends**. A 60° then two 45° bends close the original fixed terminal and keep X = 36. The entire catalog stack above the lower tee outlet is unchanged. The floor cut itself can change. This is a rigid control, separate from a claim that this routing would pass inspection.

![A mixed three-bend route under the plate](triple.jpg)

Takeoffs for 2″ hub × hub ABS from [Charlotte Pipe DC-DWV, April 2026](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf) use p. 31 part 319 (60°, A = 1¼″), p. 32 part 321 (45°, A = 1½″) and p. 33 part 324 (22½°, A = ½″). Each socket adds ¾″ from stop to face. The alternate 324 setting uses [the Revit A value](reach/bim.md) of 0.69″, changing this setback alone. A 60° fitting appearing in the catalog does not establish permission for any particular application. This experiment does not change the saved job or its part list.

The first roll is sampled every degree. For each choice solve two cone intersections for the other intermediate axis. Eliminate one center-to-center distance using the lateral endpoint. Each lip, straight pipe and frame limit is affine in the remaining distance. Clip the one-dimensional range and maximize a common reserve in the tested range. The construction does not enumerate all feasible lengths or unsampled rolls. Singular, tangency and failed profile checks can leave options undiscovered.

Recover each pose from just the four pipe cuts and three relative turns. Each pipe has radius 1.1875″. Each fitting screen combines a 1.5″ sphere at the virtual corner and two coaxial 1.5″ radius cylinders through its mouths. Bound supports against both joists, deck and bottom of bay. Check separating planes for all pairs of solids except neighboring pipe-to-fitting connections with intentional socket engagement. Failing to find a plane leaves clearance unknown. Changing the assumed profiles changes this screen. Artwork is illustrative.

| Data | Cuts reconstructed | Separated | Distinct bend orders retained |
| --- | ---: | ---: | ---: |
| Catalog | 374 | 313 | 15 of 27 |
| Only 324 setback changed | 341 | 329 | 16 of 27 |

These are selected witnesses on a roll grid. A larger count under the second setting says nothing about which dimension is correct. The screen can reject physically valid configurations or admit ones outside the assumed profile.

## Independent replay

```sh
node_modules/.bin/vite-node scripts/triple.ts | python3 scripts/triple_replay.py
python3 scripts/triple_replay.py /path/to/fixed-drop.json
python3 scripts/triple_viewer_check.py http://localhost:3000/landing.html
```

The Python check starts at (36, 3.9375, 0) with forward direction down and the first zero-roll bend towards +Z. It carries a local orthonormal basis through each turn. The remaining roll values are relative to the previous bend plane. Across both sets it reproduced every retained position within 5 × 10⁻¹⁴″, checking direction, exposure, grade and first hub height independently. It does not recheck every body clearance.

For the first 60°–45°–45° recipe the nominal cuts are about 5.72563″, 2.01585″, 1.78813″ and 23.37826″. Independent rounding to 1/16″ and 1° misses by 0.09168″ and 0.25966°. The final grade drops to 0.22613″/ft, below the ¼″/ft trial minimum. The full-precision witness does not establish tolerance to field rounding.

## Two already-cut connectors

At `/landing.html?case=fixed` choose **Use two pre-cut connectors**. Default values come from rounding only the two inner pipe lengths to the nearest sixteenth. Try 2″ and 1 13/16″. The control admits two different arrangements. The first solves with a 5.71354″ vertical cut and a 23.37730″ floor cut. The second needs 5.46913″ and 23.55946″. These displayed numbers are rounded for reading. The export retains full precision. A pair of 2″ pieces also works in one screened arrangement.

Keep the stack, floor pipe terminal, direction and fitting sequence. Assign the two connector cuts, add each adjacent takeoff and call the resulting distances d and e. On each cone branch solve

    d uₓ(θ) + e vₓ(θ) = 0.375

where θ is the first roll. Bracket every observed sign change at ½° spacing, bisect and check both endpoints. Then calculate the other two cuts and relative rotations, replay without the generated centers and repeat the interference screen. Less than 1½″ cannot cover both socket depths. A search miss at any usable length remains unresolved, since a narrow root or tangency could evade the sampling.

On the first screened example of each of the 15 catalog orders, rounding both connectors to 1/16″ and recalculating recovered 15 orders, 13 with multiple placements. Rounding them to ¼″ recovered 12. This is a check on a selected set of easy-to-verify witnesses. No general recovery rate follows. A retained length alone is different from a held pipe whose two ends are immovable. The outer cuts and angles still require a precision check. In particular, the first sixteenth example misses by about 0.152″ if the other lengths and rolls are then rounded independently to sixteenths and whole degrees.

Replay all recovered tape variants independently with `node_modules/.bin/vite-node scripts/triple_tape.ts | python3 scripts/triple_replay.py`. It checks 28, 24, 23 and 22 candidates respectively at 1/16″, ⅛″, ¼″ and ½″ increments. These sets overlap.

## Full set of short fitting orders

Fix the stack axis at X = 36. Use all nine ordered pairs and all 27 ordered triples of the three hub × hub angles. This restriction is essential. No claim here covers an extra bend, street fitting, a tilted stack, a moved hole or joint play.

For two elbows of angles A and B, the middle direction has Y = −cos(A), Z = (cos(B) − a cos(A))/b for the outlet (0, −a, b). The remaining squared X component gives up to two signs. Apply the same necessary cut and placement inequalities to a single distance. For triples the first angle gives the cone around vertical. Use p = (cos(B) − k cos(C))/(1 − k²) and q = (cos(C) − k cos(B))/(1 − k²). The second direction is p u + q w plus either sign of (u × w) times √((1 − p cos(B) − q cos(C))/(1 − k²)). Interval tests retain unresolved singularities. A placement witness must separately pass the forward check and the profile screen. A failure to verify clearance is not an exclusion.

Run `node_modules/.bin/vite-node scripts/coverage.ts`. Each entry gives orders with a screened witness, orders excluded by outward bounds and unresolved orders respectively.

| Fixed end Y | Catalog | 324 table substitution |
| --- | --- | --- |
| −8¾″ | 15 / 19 / 2 | 16 / 19 / 1 |
| −7″ | 4 / 31 / 1 | 4 / 31 / 1 |
| −6″ | 2 / 33 / 1 | 2 / 33 / 1 |
| −5″ | 0 / 36 / 0 | 0 / 36 / 0 |

At −5″ the full family fails even without using the assumed outer shell radius. A six-box interruption leaves unexamined cases and cannot give the same verdict. The 120 controls in commit a97a01a were frozen before extending the all-45° audit. They use four independent forward rolls and cuts per angularly eligible order for this grade range. The test reconstructs each target and checks that none was excluded. The controls test the underlying necessary conditions. The generator does not establish envelope clearance or field success.

Try **More bends → Check all 36 fitting orders** in the fixed-hole view. Select a ✓ to see a screened example. Select other cells to inspect the reason without replacing a displayed route. Change the end depth to 5″ to see the empty case in the same wall. Compare the full check with the small budget. The audit limit affects exclusion only. A new depth invalidates the previous cuts and redraws the floor terminal.

## Would adding more elbows work at 5″?

For the same three hub × hub parts, **no, even with an unlimited number**. The first socket must stay below the ¾″ deck and the inlet is plumb. A downstream inch of straight axis v costs at least zero excess depth, defined by −vᵧ − v𝓏/48, because fall must be at least ¼″ per horizontal foot. Summed over the entire route, the forward term telescopes. Backtracking cannot recover depth. This uses exact nominal axes and requires the same fall on the straight tangent lines through the virtual fitting corners.

The outlet is 88.8065° from plumb down, so even the largest available 60° first bend requires another. Let F be the corner-to-hub-face distance (catalog stop plus ¾″ seating depth). Between consecutive virtual corners require at least the sum of both F values, since those hubs cannot nest. After A degrees of turn from plumb the minimum excess cost per inch is

    q(A) = max(0, cos(A) − sin(A)/48)    for 0 ≤ A ≤ 90°.

If A+B < 90°, the maximum possible such sum is 82½°. Thus another hub is compulsory, and its incoming direction is at most A+B from plumb by the triangle inequality on the unit sphere. For each first pair A,B, the depth is bounded below by

    ¾ + 32/48 + F(A) + [F(A)+F(B)] q(A)
      + [F(B)+min F] q(A+B)     (last term only when A+B < 90°).

Taking the smallest of these nine outward-rounded lower bounds requires at least 5.2577″ with catalog setbacks (60°, 22½°), or 5.3444″ using the alternate 324 table (60°, 60°). A depth above that limit is undecided. The [test](../tests/triple/headroom.test.ts) cross-checks the arithmetic over 29,515 orders per set through nine bends after dropping five pairs that cannot reach the direction. The proof covers longer orders by nonnegative excess cost. Neither the arithmetic nor the proof applies to street fittings, an inlet above the underside of the deck, another port direction, other part sizes or reduced fall.

[Try the same five-inch test with direct street elbows.](street.md)

## Five cases the grid missed

Open `/misses.html`. On A05 keep 60°, 45°, 45° in that order and switch from Guided to 1° steps, then ¼° steps. Both grids miss. Guided search recovers a route after 15 angle probes. Try A21, A27, B18 or B31 for cases where switching to ¼° also succeeds.

Every option uses the selected terminal and an unchanged deck hole. If present, the X interval constrains the center of the middle elbow. The green squares each stand for one verified order of three hub elbows. A cross rules out an order by the relaxed geometric inequalities. The question mark records a work stop. Select the square to see the order and click **Restore the original order** to return. Changing orders switches to guided search. Only a verified route enables the export.

Use `python3 -B scripts/triple_replay.py return-A05.json` to rebuild a download. The [frozen checks](../tests/triple/returns/README.md) record the misses, settings and limitations separately. Reproduce the browser checks with `python3 -B scripts/misses_viewer_check.py http://localhost:3000/misses.html`. The same check accepts an absolute path to the standalone HTML.

## A05 after the work stop

Open `/misses.html?case=A05&check=body`. The frozen 60°, 22½°, 45° result is still **Work limit reached**. Select **Same point · body check** to see why adding one necessary condition settles this order for the stated trial profiles. The original 60°, 45°, 45° order already works without changing the terminal.

For two neighboring elbows, the shared centerline passes through each virtual corner, its trial 1½″ radius ball and its hub face. At minimum, each side consumes the larger of the ball radius and the center-to-mouth distance. These lengths add. Otherwise their occupied intervals overlap along that axis. With the assumed fully seated fittings the 60°, 22½°, 45° chain needs at least 3½″ then 3¾″ between centers. Counting only socket lengths had allowed 3¼″ then 3½″. The original audit only relaxed the conditions. No previously certified exclusion depended on this strengthening.

The interval proof excludes the order even with a receiving point 0.325″ lower. At 0.326″ lower a reconstructed route has only about 0.000010″ of modeled clearance. At ⅜″ lower it has about 0.0198″. These are **different terminals**. No real pipe has been moved. The lower bound uses the available vertical budget. Less drop cannot restore the missing horizontal reach under these assumptions. Actual profiles, allowable elbows, assembly and support still need confirmation.

The independent Python check starts at the receiving axis. It subdivides the final turn cone and solves both azimuths on the first leg's latitude. After accounting for minimum spacings, allocating all remaining drop to either leg bounds the reachable X displacement. It separately rebuilds the two deeper examples and verifies separation. Use the following command.

```sh
node_modules/.bin/vite-node scripts/shoulder.ts | python3 -B scripts/shoulder_check.py
```

## A little visible pipe between hubs

In the first step of `/tour.html`, select ¼″ under **Between hubs**. The
original A05 connection is real in the trial model, but leaves 0.00256″
and 0.00563″ between facing mouths. For a quarter inch on both connectors,
the original 60° / 45° / 45° order is excluded. A 60° / 22½° / 22½°
arrangement meets the target without moving the terminals. Its two inner
cuts are 2.15289″ and 3.25988″. B26 and B29 demonstrate the other outcome.

Two fully seated ¾″ sockets leave the cut length minus 1½″ exposed. For
a requested gap G, constrain adjacent center spacings by the sum of the
two center-to-mouth lengths plus G. Keep the independent body constraint
if it is larger. Apply the same bound in discovery and check both returned
cuts before display. G is a preference here. No flex or partial seating.

| Minimum exposed on both | Original cuts | Same order, new cuts | Changed order | All 27 orders excluded |
| --- | ---: | ---: | ---: | ---: |
| 1/16″ | 39 | 18 | 13 | 2 |
| ⅛″ | 29 | 22 | 19 | 2 |
| ¼″ | 19 | 22 | 29 | 2 |

Every changed order in this run followed a scoped exclusion of the original.
Each row reuses the same 72 original printed challenges. Search stops on
the first witness. B26 and B29 require a particular sideways overshoot, with
the middle center in a fixed 1/32″ interval. They still have original routes.
For these two, a separate outlet-cone sweep eliminates all 27 triples at
1/16″. Larger gaps are excluded by containment. It clips the admissible
middle X by both minimum connector lengths, then bounds the depth cost at
the extremes. The target side requires negative X on the last intermediate
leg. Both signs for the preceding leg are checked. The proof covers 471 and
563 angular intervals respectively. No claim about different terminal
positions, moved placement windows, street fittings or extra bends.

```
node_modules/.bin/vite-node scripts/pipe-room.ts | python3 -B scripts/pipe_room_check.py
```

The independent reconstruction rechecks all 210 placements, including
repeated choices, from cuts and relative roll angles. The placement gate
limits the center of the fitting. It does not simulate a cutout.

## Keep the elbows, change the reference

In `/tour.html` or `/misses.html`, select A05, choose **At least ¼″** between
hubs and change **2″ ABS dimensions** to **Charlotte Revit tables**. The
[manufacturer sources](street.md#published-dimensions) give different
stop distances on the 60° and 22½° parts. This trial substitutes both rows
together. The earlier 324-only comparison stays available separately.

A05's 60° / 22½° / 22½° plan misses the outlet by 0.80782″ if the catalog
cuts and rolls are reused unchanged. Each leg becomes longer by the two
adjacent changes in takeoff. Shortening each cut by that sum keeps all
three centers and both terminals. The end cuts have only one neighbor.

| A05, inches | Drop | First link | Second link | Outlet |
| --- | ---: | ---: | ---: | ---: |
| Catalog | 5.84039 | 2.15289 | 3.25988 | 8.97887 |
| Revit | 5.78039 | 1.90289 | 2.87988 | 8.78887 |
| Difference | 0.06 | 0.25 | 0.38 | 0.19 |

The table is rounded for reading. Download the selected full-precision
plan for replay. Recalculating the lengths does not guarantee clearance.
Try A19 for a framing conflict that a different order fixes, and B05 for
a catalog success that loses the requested gap with the table dimensions.

Of 70 catalog successes at ¼″, 67 miss the outlet with the same cuts
and rolls, by up to 0.81872″. Three keep their cuts and 44 keep the
centers with recutting. Of the remaining 23, 19 lose the gap and four
fail the framing check. Moving the bends in the same order recovers 15,
and changing order recovers seven. The full dimensional substitution
gives 69 successes in the 72 synthetic trials. B05, B26 and B29 fail in
all 27 tested hub orders at this gap. The latter two also fail in print.

The independent check reconstructs the cut lists, measures distances
between intersections and compares every recut and outlet miss. For the
three exclusions it swings back from the outlet, bounds both possible
intermediate directions and clips a polygon of possible extra straight
lengths using the fixed endpoint, depth, grade and any placement window.
All 81 order checks emptied the relaxed region in 833 angular intervals.

```sh
node_modules/.bin/vite-node scripts/reference-fit.ts | python3 -B scripts/reference_fit_check.py
```

These are two dimensional assumptions with the same ¾″ seats and trial
shells. Neither provides an as-built measurement or installation approval.
No movement in a socket is assumed. The requested gap is optional.

### How close is the nearest exception?

With ¼″ requested, choose B05 in the Revit comparison and click **How close
can we get?** The smaller gap is an opt-in 3D preview. The requested result
stays excluded. Download remains disabled for the preview. Change to B26
or B29 to see how removing this preference can still leave a seating problem.

| Synthetic case | Printed gap, inches | Table gap, inches |
| --- | --- | --- |
| B05 | 0.35879 to below 0.35950 | 0.11554 to below 0.11620 |
| B26 | 0.03655 to below 0.03733 | Excluded even at zero |
| B29 | 0.03943 to below 0.04014 | Excluded even at zero |

Each interval brackets the largest common visible length between the hub
faces. Its lower value comes from an actual reconstructed plan. Every one
of the 27 orders fails the upper value. Numbers here round outward. The
algorithm probes eight times after it has a pair of bounds. An unresolved
probe leaves the earlier bounds intact. This precision distinguishes
search effects in a nominal model. It says nothing about tape precision
or clearance during assembly. No route with an undersized cut, changed
grade or new opening is counted.

```sh
node_modules/.bin/vite-node scripts/gap-limit.ts | python3 -B scripts/gap_limit_check.py
```

The separate backward sweep covers 2,070 intervals for the six upper
tests and reconstructs all four lower placements. The last two cases
retain their 1/32″ placement windows on the second elbow. These windows
constrain centers only.

### Keep the full preference and add one elbow

Choose **At least ¼″**, **Charlotte Revit tables** and **B26** in
`/tour.html`. Try a fourth elbow. Switch to B29 and repeat. The three-bend
search excludes both jobs even with no visible pipe required. A fourth
elbow changes the result on exactly the same terminals. In both cases
the second bend still has to pass the original 1/32″ center window. All
three inner cuts must leave at least ¼″ between the mouths. The viewer
offers a separate download for this arrangement.

| Case | Turns in degrees | Second X, inches | Least visible, inches | Framing reserve, inches |
| --- | --- | ---: | ---: | ---: |
| B26 | 60, 22½, 60, 45 | 36.86493 | 0.28125 | 0.07768 |
| B29 | 60, 60, 60, 22½ | 36.87001 | 0.28125 | 0.28303 |

The search places the second center at the specified midpoint. A first
spacing gives its forward heading. Sample the last upstream ray around
the outlet axis and intersect cones to recover both possible remaining
directions. Use either adjustable link to close X and the two end cuts
to close depth and forward reach. Reconstruct from cuts and rolls. This
samples placements and can miss other four-bend answers.

B05 has a different obstruction. An arbitrary number of these three hub
types cannot meet the ¼″ gap on the stated table geometry. The first
hub must start below the ¾″ deck. Its first center must be at least
1.5″ plus its stop distance down. Every leg must fall by at least 1/48
of forward progress, including on a detour. Account for the full Z reach
at that rate. After a bend of angle a from plumb, charge the extra drop
of at least cos(a) − sin(a)/48 per inch to the next center. Where the
first two turns sum to less than the outlet inclination, a third turn is
necessary. The second leg pays at least the corresponding excess for the
sum of angles. Further legs cannot give back that spent depth.

Of the nine first pairs, the most favorable lower bound comes from two
60° fittings. The depth must be at least 5.63144″ against 5.60272″
available. Adding depth equal to that difference would only remove this
specific obstruction. It would not establish a route. Other fitting
types, a relaxed gap, another source or allowing a hub in the deck would
change the question. This is a result about rigid, fully seated,
piecewise straight centerlines in the stated model.

```sh
node_modules/.bin/vite-node scripts/four-return.ts | python3 -B scripts/four_return_check.py
python3 -B scripts/four_return_check.py four-B26.json
```

### A turn on the grade boundary

In B05 with the Revit tables, set **At least ⅛″**. The three-elbow upper
bound is below .11620″. Select **Try a fourth elbow**. The new 60° / 60° /
22½° / 22½° plan first moves right to X = 36.67354″, then comes back
left to X = 32.32218″. The last three legs run at exactly ¼″/ft. Compute
their bearings backwards from the fixed outlet at that grade and then
solve the lateral remainder. This is a special construction for the
boundary, where an angular grid can skip an entire family. The two
shorter exposed lengths are about .1251″ each. The modeled first hub
has only .000641″ of deck reserve. This is a nominal witness and demands
a check against real parts and framing.

For these three Revit hub types, the best common gap for any number of
bends is at least .1251″ to display precision and below .146″. The
unknown interval is real. For an independent upper test, use the total
horizontal displacement instead of forward Z alone. Set aside the
minimum lengths of the first two inner legs. Their three-dimensional
resultant length follows from the law of cosines at the second bend.
Its vertical drop is at least the first length times the cosine of
the first angle plus the second length times the minimum vertical
component. This also gives an upper bound on the horizontal reach of
those two lengths. All remaining pieces, including any additional
length on the first two, must pay at least 1/48 of the remaining
horizontal distance. Use the earlier tilt bound as well.

Two bends have just one inner length. Its tilt and angle to the outlet
fix the forward and absolute sideways components. The required X
displacement fixes the length or excludes that order. No two-bend
case fits at .146″. The separate sweep across all 27 initial triples
is at least .000318″ short of depth at that spacing. These limits refer
to the synthetic case and the stated menu and seating assumptions.

```sh
node_modules/.bin/vite-node scripts/eighth-return.ts | python3 -B scripts/eighth_return_check.py
```

## What if the reported outlet height is off?

Choose A35 and **At least ¼″**, then **Test ±1/16″ outlet height**.
One nominal three-bend answer loses clearance at the high reading.
The new four-elbow layout spans both extremes. Compare outlet heights.
Cut 1 changes by ⅛″ between extremes. The other cuts and all rolls stay
fixed at a given reference. Switch between the catalog and Revit tables
and the cuts are recalculated at the corresponding stops. The original
hole and any specified second-center X window stay fixed. Download a
plan for one reading only.

For each trial use the original X, Z, outlet bearing and grade. Start
with the nominal table placement including the fourth elbow when needed.
Convert each of its four or five cuts to the other reference by changing
the adjacent takeoffs. Adjust the top length for height. If either
extreme fails, solve first at the high reading and test the whole range
again. No drop is assumed glued. The end frames are fixed separately
for each reading.

This covers a continuous height interval at each of the two references.
The lower assembly translates vertically. The framing planes are linear
in that translation. Relative clearances below the first center do not
change. In the frame of the assembly the inlet pipe at any reading is a
subset of the longest tested one. The drop remains centered through the
plate. These checks do not certify arbitrary combinations of table rows
or errors in X, Z, direction, the cut itself or the actual fittings.

Across 72 synthetic positives, 59 keep their nominal table poses, ten
move bends in the same order, B25 changes order and A35 uses four.
B05 fails the table depth requirement at the high end. A successful
height range requires measuring and recutting before assembly.
Independent reconstruction at five heights under each reference checks
710 examples. The smallest observed framing or part clearance is just
.000154″. No installation allowance is inferred.

```sh
node_modules/.bin/vite-node scripts/height-range.ts | python3 -B scripts/height_range_check.py
```

## Surveying the outlet in three dimensions

In the walkthrough choose A03, **At least ¼″**, **Charlotte Revit tables**,
**Test ±1/16″ outlet height**, then **Test all three axes**. Press **Pin
drop** at the reported position. Change X, Y and Z independently. Switching
between tables and print holds the same drop from the top stop to its
lower end. Gold marks this pipe. The remaining cuts adjust before
assembly. Download the selected reading. Releasing the pin permits a
different drop. Changing cases or exiting the trial resets the selection.

Try A05 with that same initial pin. **Show unverified corner** takes you
to a specific measurement and reference where the cut calculation stopped.
Release the drop for a solution. Try B25 to see a layout that needs
coordinated adjustments across more than one inner link.

The test starts with each of the 71 successful height layouts. Keep
the upper stop fixed, keep the pipe plumb and keep the same elbow order,
rolls, outlet bearing and grade. X, Y and Z may each differ by at most
1/16″. Keep the ¼″ visible gap and any second-center window. Check the
two sets of takeoffs separately. This is a family of cut lists for a
measured end, not a single pre-cut assembly that flexes into place.

| Test on the same 71 layouts | Full box covered | Remaining open |
| --- | ---: | ---: |
| Adjust one inner link plus the two ends | 54 | 17 |
| Allow coordinated cuts on all links | 60 | 11 |
| Hold both ends of the reported Revit drop | 19 | 52 |

The last row is an independent comparison. A pin applied at another
reading or with another set of cuts can produce a different answer.
B05 is outside this table because it failed the preceding height trial.

### Why a whole box can be checked

With fixed directions the outlet displacement equals the sum of pipe
length changes times their unit axes. Solve the three independent axes
with largest absolute determinant. The residual problem has zero, one
or two free lengths. A held pipe has a prescribed change, including
when converting a plan to the other reference. The algorithm checks
seating, requested gaps, framing, placement windows and separating planes
between non-neighbor parts. A failed search for a plane remains open.

For each pair use one normal throughout the box for a given reference.
The plane can translate. Every pair of endpoint disks or corner balls
must maintain a positive projected gap. Their support offsets are
constant because radii and axes stay fixed. All remaining inequalities
are affine in the cuts. Trilinear interpolation forms a convex combination
of the eight corner cut lists, so these same inequalities hold throughout
the box. Independent reconstruction checks all eight corners and three
interior points under both references, with 1,738 complete replays
and 26,928 pair checks along the common normals.

```sh
node_modules/.bin/vite-node scripts/outlet-box.ts | python3 -B scripts/outlet_box_check.py
```

No conclusion about different rolls, unmodeled molded shapes, fitting
access, measured outlet direction, authorization to drill or code
compliance follows from this synthetic calculation.

### Choose a drop before the last measurement

On the three-axis trial press **Find one drop cut for all readings**.
In A05 the reported Revit drop does not pass every corner. A different
cut of about 5.66453″ does. Choosing it requires a loose pipe. The
comparison never silently releases or alters an existing pin.

In A14 the high and low readings each work with separate cuts. The
printed case at (+1/16, −1/16, −1/16) needs at least 5.94590″ to keep
the second center within the right edge. The table case at the opposite
corner allows at most 5.77157″ at the left edge. With these rolls no
single drop can satisfy both. A01 also has incompatible necessary
bounds. Having bounds for one reading alone does not establish that
the rest of that placement clears the deck.

For each reading solve three independent cut lengths in terms of the
drop and at most one additional free length. Pair the lower and upper
limits on that free length. Intersect the resulting drop ranges. First
use only full seating, ¼″ exposure, the second-center window and the
first mouth below the deck. Then test the extra condition of the first
trial corner sphere below the deck. For constructive results include
all common separating directions, use the midpoint and replay it at
all corners. A numerical failure to find a placement stays open.

| Fixed rolls across 71 cases | Cases |
| --- | ---: |
| Reported Revit drop already works | 19 |
| Can select a different drop before cutting | 9 |
| Necessary ranges conflict across measurements or references | 31 |
| A single corner already violates necessary constraints | 10 |
| Conflict depends on the assumed first corner sphere | 2 |

A02 and B11 depend on the 1½″ model radius. A02 would require at
least 5.68750″ under the printed model and at most 5.63403″ under the
table setbacks. Confirm the molded profiles before relying on this
distinction. None of the conflicts rules out a different arrangement.

```sh
node_modules/.bin/vite-node scripts/drop-choice.ts | python3 -B scripts/drop_choice_check.py
```

The independent calculation uses SciPy linear programs in absolute cut
coordinates. It checks the necessary limits and reconstructs the 448
corner plans for the 28 positive results.

### When the drop is already cut

In the same range controls select A22 and Revit tables at zero offsets.
Pin the drop and choose **Try other elbow arrangements**. Preview with
the current pin. The 5.51321″ drop stays at both original endpoints.
The first roll is 20.25° in the recovered 60° / 45° / 22½° arrangement.
Move all three sliders and switch references. Restore the elbows to
compare the original arrangement at the same offsets. For B22 the
sampled search has no alternative for that pin. If the drop is loose,
release it and repeat. A 7.08856″ cut covers the box in the new arrangement.

For each of 27 orders, sample the first bearing at ¼° and solve both
cone intersections when distinct. Eliminate the last run using grade.
Lateral position and remaining fall give a two-by-two system for the
two middle lengths. Clip against the second-center window, minimum cuts,
first deck limits and both references at all corners. Shortlist up to 32
in descending order of spare drop range, then require the common planes
and forward replay described above. An empty list leaves other rolls,
near-singular systems and more fittings open.

| Cumulative coverage over the same 71 cases | Verified |
| --- | ---: |
| Original nominal drops and original rolls | 19 |
| Keep those drops and try triples at whole degrees | 33 |
| Keep those drops and try triples at quarter degrees | 36 |
| Also allow a new drop when still loose | 40 |

A22, B20 and B28 gain coverage at quarter degrees. Three additional
pre-cut choices come from the earlier fixed-roll search and B22 from
reorientation. The 31 remaining cases have no shared solution from
these searches. This exercise allows the installer to measure the
outlet before cutting the other pipes. It does not test one precut kit.

```sh
node_modules/.bin/vite-node scripts/drop-choice.ts > /tmp/drop-baseline.ndjson
node_modules/.bin/vite-node scripts/outlet-box.ts --reorient | python3 -B scripts/outlet_box_check.py /tmp/drop-baseline.ndjson
```

### When no three fixed rolls can cover the readings

The window constrains the **center** of the second elbow. It is a
synthetic placement limit. It says nothing about the diameter of a hole.

Open A14 and test all three axes. The 1/32″ interval is too narrow even
if the first center can be anywhere below the deck. It would need at
least 0.039173″ total travel, or 0.052780″ under the trial 1½″ first
corner radius. These are necessary widths. A wider interval alone
does not demonstrate a solution.

For any fixed plumb drop and three fixed turns let the first center be
at height F. Project away the final straight of grade g inches per inch.
Use X for the receiver offset in X and Y,Z for its height and forward
position. The two middle runs d and e with unit axes u and v must solve

    X           = u.x d + v.x e
    H=F−Y−g Z   = (−u.y−g u.z)d + (−v.y−g v.z)e

A singular system cannot cover independent X and Y variations. Otherwise
the second-center offset m = u.x d is a linear function of (X,H).
The readings cover X ± r and H ± (1+g)r independently for r = 1/16″.
Gravity and the first corner put F between Y and −0.75−R at nominal,
using R=0 for the deck alone and R=1.5 for the trial corner.

Take M to be the maximum of |X| and |H|/(1+g) at those two limits.
For the synthetic trials M > r. Points (1 ± r/M)(X,H) are both allowed
readings for any chosen F. Their middle offsets are (1 ± r/M)m.
To stay in a window of full width W centered C inches from the plumb
line requires W/2 ≥ |m−C| + |m| r/M ≥ |C| r/M. This uses no angle
grid, elbow catalog or assumptions about which cuts to adjust.

Across the 48 constrained cases the deck alone rules out 21 shared
three-elbow recipes. The corner radius rules out five more. Of these
five, A35 and B26 already have a verified fourth-elbow solution. That
extra link makes the two equations underdetermined. Of the 31 cases
left open by the alternative-order search, 21 fail the deck test, three
more fail the trial radius test, and seven remain undecided here.
This is a limit on reusing **one setup for every reading**. A particular
reading, re-rolling after survey, or using more elbows is a separate test.

```sh
node_modules/.bin/vite-node scripts/outlet-box.ts --reorient > /tmp/alternatives.ndjson
node_modules/.bin/vite-node scripts/window-bound.ts | python3 -B scripts/window_bound_check.py /tmp/alternatives.ndjson
```

The independent rational test bounds the possible coefficients of the
linear function using the opposite extremes of the measurement box.
It checks consistency with each successful three-elbow replay.

### Use the extra elbow to hold the mark

Try A14 at the nominal table reading. Pin the drop, then choose **Try
four elbows with center on mark**. Preview the 60° / 22½° / 60° / 22½°
option. The original 5.82873″ drop stays fixed and the second center
stays at X = 37.78623″ throughout the range. Within each reference the
first inner cut stays constant too. The grade and receiver direction
are unchanged. Use the three sliders to inspect the remaining cuts.

With four elbows, choose the first inner spacing and use it to fix the
sideways position of the second center. Choose the penultimate direction
on a cone about the outlet, then intersect two cones for the remaining
direction. Eliminate the last run by grade. The other two intervals can
absorb the sideways and height changes. Clip the allowed drop length
against the corner readings, then replay the remaining three cuts with
the first two fixed. As before, test the common separating planes for
each reference and blend the corner solutions inside the box.

The constructive search samples six first-link spacings, the forward
first leg and a one-degree final cone grid in the lower half. It fully
checks up to 32 candidate sets. These are search choices. Failing to
find a set leaves that drop open.

| 71 targets with height solutions | Original plumb cut held | Different cut allowed |
| --- | ---: | ---: |
| Original arrangement or reoriented triples | 36 | 40 |
| Also try the four-elbow center constraint | 69 | 71 |

Of the 31 previously open, 30 keep the nominal drop and A17 uses a
different drop. Of the four previously requiring a different cut, A35,
B22 and B29 regain their original drops. B26 retains the prior four-bend
solution on a different drop. This is still a synthetic comparison on
the 71 height successes. B05 is separate. Even small manufacturing
differences, glue access and field measurements remain untested.

```sh
node_modules/.bin/vite-node scripts/outlet-box.ts --anchor | python3 -B scripts/outlet_box_check.py /tmp/drop-baseline.ndjson /tmp/alternatives.ndjson
```

The script compares earlier outcomes, rebuilds corners and intermediate
readings, and checks the marked center and first link independently.

### Two drops left installed

A17 and B26 can both use four elbows with a new cut. To compare the
two **original** drops use the Revit reading at zero offsets, test
all three axes, and pin the drop before trying other arrangements.

For A17 one common set of rolls is impossible across the full range,
even with additional hub elbows from the tested library. This is a
two-reading argument. Each reading by itself remains a separate question.

1. Take the high and far outlet and the low and near outlet, keeping
   X nominal. Charge 1/48 of forward travel on every segment. Under
   the Revit setbacks, ¼″ exposure and the original pin, the existing
   depth bound rules out all first pairs except two 60° elbows at the
   high outlet. One elbow cannot reach the requested direction.
2. Let H be the high reading's drop from the first center less Z/48.
   The first inner spacing d is at least 4.37″. With its fixed direction
   u it consumes d(0.5 − u.z/48) of H. Use u.z ≤ sin(60°) for an
   upper bound on d. Divide the minimum sideways offset by this upper
   bound to get a minimum |u.x| and tighten the maximum u.z. The later
   runs have at most 0.013185″ excess drop left.
3. From high to low the required excess increases by (1 + 1/48)/8.
   The first spacing can grow by a fraction at most the window width
   divided by the minimum offset. Even charging that fraction of all
   H leaves at least 0.09611″ additional excess for later runs.
4. Each remaining foot of centerline needs at least 12/√2305 inches
   of fall. The low reading thus bounds the total length available
   after the first spacing. The next inner link is at least 3.75″.
   Any later inner link needs at least 3.13″ and must leave 3.75″
   for its predecessor chain. No such link can grow by a factor over
   7.821. With the same rolls the excess per inch stays constant and
   nonnegative. The final straight adds zero excess at ¼″/ft. Thus
   the later runs can add at most 0.08993″, including any overshoot.

B26 passes that initial depth screen for three first pairs. Allowing
the second center to move within its interval still found no single
setup at the sampled angles. The more detailed search starts the
penultimate ray at minimum grade, tests 1/16° steps for 22½° and
tries six first bearings per pair. It clips the inner lengths separately
per corner and reference. At most 12 candidates get full replay.
This leaves B26 open. On A14 that cap also stops short even though
the center-on-mark search already produced a route.

```sh
node_modules/.bin/vite-node scripts/outlet-box.ts --anchor > /tmp/anchored.ndjson
node_modules/.bin/vite-node scripts/held-depth.ts < /tmp/anchored.ndjson | python3 -B scripts/held_depth_check.py /tmp/anchored.ndjson
```

The check uses high precision trigonometry and independently minimizes
the first spacing cost for A17 using its monotone derivative.

### Choose the loose fittings after surveying

Keep the original drop pinned. Divide the ±1/16″ outlet height error
into four bands of width 1/32″. For each reference, try a separate rigid
four-elbow setup per band. Keep the full ±1/16″ errors along X and Z.
Replay all eight corners of the selected band with common separating
directions. Interpolate only within that band and only for that reference.
The installer still measures the actual outlet before cutting the other
three pipes.

| Original drop | Printed dimensions | Revit table |
| --- | --- | --- |
| A17 | Lowest band | Open |
| B26 | All four bands | Two lower bands |

These are constructive results. The search starts at 60°, tries six
first spacings and samples a 15° sector of the last cone at ⅛° steps.
A missed band can still contain feasible readings. A change of reference
requires checking that reference again.

```sh
node_modules/.bin/vite-node scripts/survey-band.ts | python3 -B scripts/survey_band_check.py /tmp/anchored.ndjson
```

To inspect this difference, select B26 at a ¼″ gap with Revit tables.
Test outlet height, then all three axes. Pin the drop at zero offsets.
Choose **Choose elbows after measuring**. The four buttons show which
ranges have a replay. Select the highest one, then switch to the printed
catalog and repeat. The height slider stays inside the selected range.
Changing reference or releasing the pin leaves that comparison. A saved
reading includes its reference, band limits and pinned endpoints.

### A single outlet reading that fails after measuring

On A17, pin the original Revit drop at zero offsets with ¼″ between
hubs. Choose **Inspect high and far outlet**. At +1/16″ in both Y and
Z the original drop prevents an exact assembly even after measuring.
Release the drop and try four elbows with the second center on its mark.
The recut restores that reading. Other fittings, a change to the center
constraint, a different preference or a different reference need a new
calculation.

The first pair can only be two sixties by the depth test. Orient local
X toward the second center. The first run must point forward and its
sideways travel lies in the center window. Its minimum length is 4.37″.
Bound its maximum length by charging the fall beyond Z/48, then tighten
that upper bound using its minimum sideways component. This bounds its
horizontal heading. The small remaining excess fall bounds the downward
component of each subsequent unit axis between 1/√2305 and 0.025046.
This follows by dividing the excess by the 3.13″ minimum later spacing
and allowing forward component up to one. The last axis is known.

For adjacent axes whose downward components are a and b, a bend of
angle T makes a horizontal turn with cosine

    (cos T − a b) / (sqrt(1 − a²) sqrt(1 − b²)).

Check both hands of the second 60° turn. One cannot make enough forward
progress. The remaining depth allows at most seven more turns. If those
turns were planar their total would be a multiple of 7½°. Bound each
turn's change from that planar value using outward-rounded intervals
on the horizontal unit circle. Rotation preserves distances, so the
chord errors add by the triangle inequality. The nearest of the 48
planar directions is at least 0.00857 away. The combined chord change
is at most 0.00415. Even allowing all sequences, the missing rotation
cannot be recovered within this library and pin.

```sh
node_modules/.bin/vite-node scripts/heading-bound.ts | python3 -B scripts/heading_bound_check.py /tmp/anchored.ndjson
```

The independent calculation brackets the first length with high-precision
bisection and works in degrees. It puts the second heading between
20.989° and 21.958°, at least 0.542° from the grid. All later rotations
can drift by at most 0.232° together. The viewer shows the more
conservative interval bounds.

### A preference exception with the original B26 pin

Open B26, test all three axes and pin the nominal Revit drop with a
¼″ target. If starting from the walkthrough shortcut, choose **Return
to one setup**. Select **Preview 11/64″ between hubs**. The viewer goes
to the smallest visible gap in that arrangement. Release nothing.

The shortest exposed section is 0.175903″ at the Revit reading with
X −1/16″, Y +1/16″ and Z +1/16″. It misses the original preference by
0.074097″. The upper drop stays at 5.515185″. The elbow order is
60°, 22½°, 60°, 45°. Full ¾″ seats, grade, framing limits, trial
profiles and the second-center window still apply at both references.
The preview blocks downloads even on an individual reading with
enough gap. Restore the preference to return to the original controls.

The grid run steps down from 15/64″ in 1/64″ increments. At each step
it tries the center mark, then allows the center to move inside the
window. B26 first succeeds at 11/64″. This is a demonstrated option,
not an optimum. The same search on A17 remains open down to zero.
Opening a preference cannot authorize changes to physical, structural
or regulatory requirements.

```sh
node_modules/.bin/vite-node scripts/near-gap.ts | python3 -B scripts/near_gap_check.py /tmp/anchored.ndjson
```
