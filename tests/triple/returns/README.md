# Frozen wall-to-floor challenges

Dec 30, 14:44 UTC. These files predate the discovery run. A is the development batch. Keep B reserved until a recovery algorithm and its limits are committed. The answers exist for independent verification only. Never give their cuts, axes, rolls or margins to discovery.

Each batch has 44 terminals. The first 12 test a free middle corner. The next 12 end within ½″ of the drop in X. The following 12 return from a middle corner at least ¾″ outside the two endpoint X coordinates. For the latter 24, constrain the middle **center** to an interval of width ⅛, 1/32 or 1/64″ as a placement challenge. This does not represent a gap through which the physical elbow fits. The final eight are shallow controls. Even a ½″ setback requires the first center at least 2″ down and the next at least another 1¼″ below that, allowing only seated cuts and elbows through 60°.

The Python generator works backwards from a planted terminal direction. It chooses the preceding ray by rotation, then intersects a horizontal latitude with the middle turn cone. It checks the framing, separated non-neighbor profiles, fall, seats and endpoint ranges. A second forward calculation from relative rolls and cuts checks each construction. Inputs and answers have separate hashes. These synthetic positives deliberately share the nominal elbow library and framing model with the planner. They measure discovery under those assumptions only. Real shapes, glue access, permitted use and field dimensions remain unverified.

Compare the original 1° search and a ¼° search with the same order. Keep bounded negative checks separate from search misses and budget stops. Record the original results before adapting discovery on A. Compare other fitting orders separately. A different working order can solve a terminal while leaving a miss on the specified sequence. Replay discoveries from cuts and relative rolls.

From the project root, regenerate into a new directory and check the frozen hashes.

```sh
python3 -B scripts/freeze_returns.py /tmp/new-returns
(cd tests/triple/returns && sha256sum -c SHA256SUMS)
```

## A before adaptation

```sh
node_modules/.bin/vite-node scripts/return-batch.ts A > /tmp/baseline.ndjson
python3 -B scripts/score_returns.py A < /tmp/baseline.ndjson
```

The recorded output is in A-baseline.ndjson. With the specified bend order, 33 of 36 positive targets were recovered on a 1° grid. A05, A21 and A27 were missed. The ¼° grid recovered 35 of 36 but still missed A05. All 68 recovered routes replay independently and pass the Python separation check. All eight shallow controls were excluded. No known positive was classified as excluded. These cases do not establish a rate for unmeasured jobs.

## Guided search · limits before B

For a **given** order, test both halves of the full roll circle by subdivision in the tangent of the half-angle. Traverse surviving intervals breadth first. Reject an interval only using the existing necessary conditions. On each surviving interval try its midpoint, both cone intersections and the same clipped-length candidate as the grid. Require independent reconstruction, framing, the middle placement interval if present, and the same separation screen. Stop at the first passing witness or 4,096 intervals, at most 24 subdivisions deep. Preserve any surviving unsolved leaf. Budget exhaustion and unresolved leaves never certify an exclusion.

On A, all 36 verified and the eight shallow controls were excluded. A05 took 30 intervals including 15 midpoint trials. A21 took 32 intervals and A27 took 23. The observed first roll in the construction instructions uses the local axial sign convention. It can have the opposite sign from the world heading. See A-guided.ndjson.

```sh
node_modules/.bin/vite-node scripts/recover-return.ts A | python3 -B scripts/score_returns.py A
```

## Reserved batch and alternate orders

The guided search and budget were committed at 57c976f before running B. Each batch has 36 planted positives and eight shallow controls. The search saw only the input file. All recovered builds passed the independent Python replay including profiles. Every shallow control was excluded.

| Same order | A recovered | B recovered | Remaining misses |
|---|---:|---:|---|
| 1° | 33 | 34 | A05, A21, A27, B18, B31 |
| ¼° | 35 | 36 | A05 |
| Guided | 36 | 36 | None in these batches |

On B the finer grid and guided search both recovered all positives. The guided method tested 438 first-roll midpoints on B and 409 on A. The grid comparison scans all 1,440 positions per terminal at ¼°, while discovery stops at a verified result. Counts are not a runtime comparison.

Testing every ordered triple of these three angles on the five initial misses gives the following separate result, including each specified order. Each passing order lists just one representative. This does not count all possible layouts.

| ID | Verified orders | Excluded | Work limit |
|---|---:|---:|---:|
| A05 | 5 | 21 | 1 |
| A21 | 3 | 24 | 0 |
| A27 | 6 | 21 | 0 |
| B18 | 6 | 21 | 0 |
| B31 | 7 | 20 | 0 |

The unresolved order is A05 with 60°, 22½°, 45°. Preserve this outcome even if subsequent work settles it. The 27 recovered orders were checked by a separate Python reconstruction. The exclusions use necessary geometric inequalities for these orders. These counts say nothing about street fittings, other sequences or an actual field success rate.

```sh
node_modules/.bin/vite-node scripts/return-batch.ts B | python3 -B scripts/score_returns.py B
node_modules/.bin/vite-node scripts/recover-return.ts B | python3 -B scripts/score_returns.py B
node_modules/.bin/vite-node scripts/other-returns.ts | python3 -B scripts/other_returns_check.py
```

## Fresh holdout and paired stress test

Frozen at 16:35 UTC after the guided search and before scoring. C uses a
fresh seed (2331635) and the same independent construction as A and B.
The commitment is 36 planted positives and 8 shallow controls. D repeats
the 24 laterally constrained C positives with the **same** solutions,
terminals and orders, shrinking only the permitted second-center X interval
by a factor of 64 around the planted value. The narrower widths are 1/512,
1/2048 and 1/4096 inch. This intentionally extreme placement constraint
tests numerical discovery. It does not model realistic measuring precision.
D adds no independent terminals to the positive count.

Use the committed 1°, ¼° and guided limits. Never pass the answer files to
discovery. Keep incomplete searches open and record all misses, even if
another order or more work later recovers an example.

```sh
python3 -B scripts/freeze_returns.py /tmp/fresh-returns --holdout
(cd tests/triple/returns && sha256sum -c HOLDOUT.sha256)
for batch in C D; do
  node_modules/.bin/vite-node scripts/return-batch.ts "$batch" | python3 -B scripts/score_returns.py "$batch"
  node_modules/.bin/vite-node scripts/recover-return.ts "$batch" | python3 -B scripts/score_returns.py "$batch"
done
```

### Holdout result with the specified order

The solver and limits stayed fixed. Inputs and answers were committed at
f41481a before scoring. Every witness passed the separate Python replay
including the second center and separation screen. A and B regenerated
byte for byte. The 24 shallow terminals were excluded by all three runs.

| Batch | Planted positives | 1° recovered | ¼° recovered | Guided recovered |
| --- | ---: | ---: | ---: | ---: |
| A · development | 36 | 33 | 35 | 36 |
| B · reserved | 36 | 34 | 36 | 36 |
| C · fresh | 36 | 35 | 36 | 36 |
| D · paired subset of C | 24 | 19 | 24 | 24 |

C21 was missed at 1°. Narrowing the intervals on the same terminals
kept that miss and introduced four more at 1° (D18, D22, D24 and D34).
All five were recovered at ¼° and by subdivision. The guided search
visited up to 52 intervals in C and 56 in D. These figures describe
one generator and the declared envelope model. They give no estimate
of coverage across installations or other part families.

## Remove the elbow order

The second run sends only positions, outlet grade, center window and
dimension source to discovery. It strips the case name, group, expected
order and answer. Every site gets the same 27 orders and the same
4,096-interval limit for each order. The separate checker restores the
labels afterwards. This tests **three** catalog hub bends below the deck,
with full sockets, no extra gap requirement and the original trial profiles.

| Available angles | Targets recovered | All allowed triples excluded | Targets left open |
| --- | ---: | ---: | ---: |
| 45° | 27 | 81 | 0 |
| 22½° and 45° | 49 | 59 | 0 |
| 45° and 60° | 86 | 22 | 0 |
| 22½°, 45° and 60° | 108 | 0 | 0 |

At 95 positive sites at least one *other* order worked. On 87 the first
successful order in ascending lexicographic order differed from the planted
one. These are synthetic targets constructed from the full library. Results
cannot be used to estimate the fraction of installations needing a 60° bend
or to infer permitted applications for the fitting.

Of the 2,916 positive-site order tests, Python reconstructed all 896
witnesses and checked the center window and separate profile screen.
The solver excluded 1,968 orders. 52 orders on 28 sites reached the work
limit. Each of those sites had another successful order. The other 648
tests are 24 shallow terminals × 27 orders, all excluded. The reported
budget count includes A05 even though a later, different profile check
can exclude one of its orders. No result rules out other parts, additional
turns, different framing or a different site model.

```sh
python3 -B scripts/hidden_orders_check.py --inputs > /tmp/placements.json
node_modules/.bin/vite-node scripts/hidden-orders.ts < /tmp/placements.json > /tmp/orders.ndjson
python3 -B scripts/hidden_orders_check.py < /tmp/orders.ndjson
cmp /tmp/orders.ndjson tests/triple/returns/hidden-orders.ndjson
```

## Transfer the two internal cuts to a tape

Keep the 108 exact guided triples in their specified order. Round just the
two short pieces to the nearest 1/16″ (half up). Preserve the original
direction, endpoint, middle-center limits and nominal envelope assumptions.

* Without changing the rolls or outer cuts, all 108 miss the point. Median
  error is 0.023794″, from 0.002759″ (B19) to 0.052871″ (C18). None of
  those distances is treated as permissible socket movement.
* Holding those two pieces to their new lengths, solve both outer lengths
  and re-roll. 67 meet the original order. Two more work with different
  elbows (A20 and C20), giving 69 with both connectors held. This does
  not fix the connectors in space.
* Before cutting, try either adjacent tape mark on each piece in the
  original order. This adds 15 to the original 67. A20 is common to this
  group and the two recovered by changing fittings. Altogether 83 have at
  least one demonstrated choice in these searches. The other 25 remain
  unresolved by this step.

The solver scans both roll branches in half degrees and refines sign
changes. It can miss tangencies and narrow cells. Recheck the placement
window after solving and independently replay all 84 recovered choices.

### What the fixed lengths can rule out

For the 39 terminals without a positive-clearance result on the nearest
pair, test all 27 triples independently. Let d and e be the two fixed
center distances. Let u and v be those directions in flow order and g
the terminal grade per inch. Sweep uₓ from −1 to 1, across every roll.
The first bend fixes uᵧ. Retain both square roots for u_z. Since the
receiving line has no X component, vₓ = (Δx − d uₓ) / e. Its other
components lie on the cone of the last bend. With last angle c, they
equal (−g cos c + h, cos c + g h) / √(1 + g²) for both signs of
h = √(sin² c − vₓ²).

Require the dot product for the middle turn, space for the first inlet
under the deck and last outlet before the target, downhill grade and the
placement interval. Interval arithmetic widens the input measurements
by 10⁻¹²″ for calculation. No assumed bulb radius is needed here.
A surviving box at a precision or work limit stays open.

All 192 positive controls survived. 996 of 1,053 orders were excluded
in 9,821 interval boxes. At 11 sites all 27 were excluded with these
two lengths in this order, even allowing real-valued outer cuts and rolls.
A22 has a miss of just 0.013456″ after rounding, yet no triple works with
those pieces. C18 has the largest miss but works with adjacent marks if
the internal pieces are still uncut. This is why size alone cannot
classify a residual. The remaining 57 orders on 28 sites need separate
checks. Swapping cuts, other lengths and other parts are outside this test.

```sh
node_modules/.bin/vite-node scripts/return-marks.ts > /tmp/marks.ndjson
python3 -B scripts/return_marks_check.py < /tmp/marks.ndjson
python3 -B scripts/held_marks_check.py < /tmp/marks.ndjson > /tmp/held.ndjson
cmp /tmp/marks.ndjson tests/triple/returns/marks.ndjson
cmp /tmp/held.ndjson tests/triple/returns/held.ndjson
```

### Are the open orders actually blocked?

Keep contact outside the positive-clearance result. Each bend occupies
the axis of the joining pipe as far as its mouth or the edge of its 1½″
trial ball, whichever reaches farther. Subtract those two extents from the
center distance. This is necessary for separation of the assumed solids
and does not establish their actual molded dimensions.

The 57 open orders include 14 with a strictly negative axial gap for the
assumed solids. The other 43 have zero gap. Reconstruct all 43 from
the nominal lengths and rolls. They reach the exact outlet within the
numerical replay thresholds. Check a common supporting plane normal to
the connector at each contact and strictly positive separation everywhere
else. There are 42 examples of abutting faces with a 1½″ insert and one
(C15) where only the two modeled corner balls touch. All 28 sites have
at least one contact example. The strict planner therefore distinguishes
69 with positive separation, 28 at contact only, and 11 excluded by
necessary conditions even without the bulb assumption. These 108 sites
use **both internal lengths held in order**. A different pair can change
the answer.

In A05, the two internal cuts round to 1½″ each. At 60°–45°–45° the
two ¾″ seats at either end use up each connector. Both pairs of mouths
touch. At 60°–22½°–45° the same cuts would overlap the two trial
shoulders by ¼″ each. Neither is a positive-clearance construction.
Obtain actual dimensions and check assembly access before treating
contact as a useful option.

```sh
node_modules/.bin/vite-node scripts/contact-marks.ts > /tmp/contact.ndjson
python3 -B scripts/contact_marks_check.py < /tmp/contact.ndjson
cmp /tmp/contact.ndjson tests/triple/returns/contact.ndjson
```
