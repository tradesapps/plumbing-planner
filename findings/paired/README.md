# Lane 4 paired challenge · #232

The [protocol](https://github.com/tradesapps/plumbing-planner/issues/232#issuecomment-8204797739) was recorded before the first run. The baseline solver is frozen at `2a14051f15f8c76f94b026d9b8cd8c18db1af634`. Run the following in a checkout containing the scripts with npm dependencies installed. The commit introducing this file has the same solver as the frozen baseline.

```sh
python3 scripts/pair_reference.py > /tmp/known.json
npx vite-node scripts/pair-challenge.ts /tmp/known.json /tmp/recovered.json menu
python3 scripts/pair_reference.py --audit /tmp/recovered.json
```

## What is independent

Python constructs all reference endpoints with scalar equations, azimuths, catalog stop lengths and trigonometry. The TypeScript runner verifies supplied ends and compares them with fully assessed geometry before scoring. It sends **only two centers and two diameters** into discovery, without group, cut, grade, reference route or setting hint. Python separately reconstructs the first reported witness or allowance miss on each site. The engineers’ assumptions, catalog and framing are shared. The cases are deliberately constructed to test different weaknesses. They are neither a random sample of plumbing jobs nor a validation by a second person.

## Frozen result

| Cases | Direct four grades | Both patterns, 21 probes | Both patterns, 100 probes |
|---|---:|---:|---:|
| Ample room | 24/24 | 24/24 | 24/24 |
| Narrow grade interval | 0/24 | 0/24 | 24/24 |
| Offset needed | 0/24 | 0/24 | 24/24 |
| Longer offset connector | 0/24 | 0/24 | 0/24 |
| Known positive total | 24/96 | 24/96 | 72/96 |

Both-pattern queries at budget 0 returned no witnesses. At budget 100 the finite menu was exhausted. Every omitted positive had an independently verified longer connector. The solver left these cases open. It correctly flagged the 16 clearance-only controls and all 16 physical obstructions. These 32 controls are outside the positive denominator. The first 88 reported routes (72 fits and 16 allowance misses) rechecked in Python within 1.5 × 10⁻¹⁴″ at their endpoints. Time for all budgets and reference checks on this run was about 12 s, excluding Python startup and the final reverse audit. See [baseline.json](baseline.json).

The first three cut choices were 1¾″, 2″ and 2½″. The last group intentionally probes longer cuts. A better result on these same examples after seeing their failures is a regression result. It needs separate validation on new cases.

## Continuous connector fallback

The first recovery method retained the two fitting patterns but limited connector cuts to three presets. For fixed wall grades, write C for connector cut. Between centers the length is C + 3. The transverse distance left for the two parallel legs is 16 − (C + 3) w.z, where w is the intervening pipe direction. Divide by v.z (outer direction) to get total outer length. Subtract 13⅞″ for the outer takeoffs and socket depths, then split the remainder in half. This exposed length decreases with C. The middle gap C − 1½″ and the space between wyes increase with C. Intersecting those inequalities gives a necessary window. The last crossing of the shrinking gap with the increasing ones maximizes the smallest gap. Check all remaining conditions from the actual cuts before counting a witness.

The original menu remains first. A failed menu with openings still in play can trigger extra connector probes. The same budget covers both. A budget of 64 can now be a cutoff even when the original 64 items were all tried. No claim of complete continuous search follows. Use **menu** for the original rule, **length** for the additional cut calculation at existing grades, **adaptive** for the cut calculation plus wall-grade endpoints, and **tape** for a 1/16″ connector grid with endpoint grades allowed. The tape policy constrains the offset connector only.

The separate [48-case protocol](https://github.com/tradesapps/plumbing-planner/issues/232#issuecomment-8204874779) and reference endpoints were frozen at a6fc58e before the new search. Python uses a different seed and solves for B's hole center given a target link gap. The reference-only input range was widened to allow inspection of cuts over 3″. No extra search choices were in that baseline. Each target is nominally feasible by design. These cases test a transition at tight hub spacing. They don't represent average jobs.

| Test at 100 probes | Original menu | With continuous cut | First selection has 1/32″ bore-center reserve |
|---|---:|---:|---:|
| Original 96 positives, after seeing the failures | 72 | 96 | 43 |
| Separate 48 tight positives | 0 | 48 | 0 |

Python rebuilt all 112 returned original witnesses (96 fits and 16 near misses) and all 48 new fits from the selected parameters, within 2 × 10⁻¹⁴″. All original controls kept the correct category. Among the 48 new nominal fits, 37 have an exposed socket gap under 1/16″. On the selected grades 20 have no sixteenth-inch connector mark in the interval. A fresh solve using the tape policy found a grid cut for all 48 by also considering different wall grades. In 23 of those first tape suggestions a branch sits at the numerical grade minimum. The 1/32″ test holds each route fixed, independently shifting either opening center that far along X. Losing the requested extra space is different from hitting wood. The check makes no claim about changing pitch, repositioning pipe or fitting inaccuracies.

[Original regression](regression.json) · [Transition baseline](transition-baseline.json) · [Cut only](transition-length.json) · [Cut and grade](transition-adaptive.json) · [Tape](transition-tape.json)

```sh
python3 scripts/pair_reference.py --transition > /tmp/transition.json
npx vite-node scripts/pair-challenge.ts /tmp/transition.json /tmp/check.json menu
npx vite-node scripts/pair-challenge.ts /tmp/transition.json /tmp/check.json length
npx vite-node scripts/pair-challenge.ts /tmp/transition.json /tmp/check.json adaptive
npx vite-node scripts/pair-challenge.ts /tmp/transition.json /tmp/check.json tape
```

## Off-center challenge

The [frozen input code and baseline](https://github.com/tradesapps/plumbing-planner/commit/a4e29f2e0d53813198fb8952eeb21c26ac225fa4) establish a third independent construction. Seed 2321231. Each case starts from a known assembly. The two specified holes stay fixed during discovery. Discovery receives only the location and diameter of each aligned pair. The planted grades, cut and lateral positions are withheld. Some sites admit more than one solution.

| Group | Planted | Centered search | Use room |
|---|---:|---:|---:|
| Inside | 12 strict | 0 | 12 strict |
| Different bore diameters | 12 strict | 0 | 12 strict |
| Near the allowance limit | 12 strict | 0 | 12 strict |
| Reduced reserve | 12 near | 0 | 12 near |

[Centered baseline](shift-baseline.json) and [Use room](shift-recovery.json) at budget 100. The first 21 probes miss all. Python rechecked all 48 selected routes with maximum endpoint discrepancy under 1.8 × 10⁻¹⁴″. The 36 strict choices all have an exposed gap below 1/16″ and none retains the full reserve under 1/32″ of adverse movement in a bore center. A route with reduced reserve gives no proof that every other route requires that exception.

For a fixed slope g and approved projected diameter D, available displacement on either side is (bore diameter − D √(1 + g²))/2 − 1.125g. The last term is the shift to the outermost timber face. With no pins, a trial common gap d leaves that much less travel at each hole. The largest wye spacing for this order occurs at the left limit for A and right limit for B. Intersect this with the connector calculation. With pins, holding an axis alone can move the lower end. At fixed grades, the stations and connector length determine the XYZ ends affinely. Intersect the pin equalities with the hole and socket inequalities and search the vertices for a large common gap. These numerical methods generate candidates. The full assembly and replay still have to pass.

```sh
python3 scripts/pair_reference.py --shifted > /tmp/stations.json
npx vite-node scripts/pair-challenge.ts /tmp/stations.json /tmp/centered.json adaptive
npx vite-node scripts/pair-challenge.ts /tmp/stations.json /tmp/room.json slide
python3 scripts/pair_reference.py --audit /tmp/room.json
```

## Outlet challenge · fixed in-plane vent directions

The generator in scripts/outlet_reference.py was frozen against e74d41f, before extending B to off-center positions. Seed 2321232 gives 128 synthetic cases near the finite downstream limit. Every A/B lean pair is prescribed, fixing the corresponding arm grades. All sites retain four openings and the fixed 52″ horizontal main. Direct branches and bends on A already fail the continuous spacing test even without the extra allowance. The input file SHA-256 under Python 3.12 is 798e5da731799b03538cafa3a4b73ec9951073cd70577a4d949cc8f648d23eac.

32 ordinary fits, 32 tighter fits, 32 cases with a wood-clear reference that needs reduced allowance, 32 controls where the two wyes and last socket consume too much of the downstream main. The last claim concerns the three chosen shapes only. The generator works backwards from the finite end. Half the positives provide a held 3″ inlet, constraining the first wye. The solver receives only the site including both measured leans and any fixed inlet. The planted connector, pattern and drop axes are withheld. Independent Python reconstruction checks each selected route at the largest budget.

Run from the repository root.

```sh
python3 -B scripts/outlet_reference.py >/tmp/outlet.json
npx vite-node scripts/outlet-challenge.ts /tmp/outlet.json /tmp/prior.json prior
```

The [prior result](outlet-before.json) uses Use room followed by centered B with the same remaining budget. Limits of 0, 1, 5, 21 and 100 count candidate probes. Computation used to generate a candidate is separate. Search can leave probes unused. The control tests current capabilities with measurements supplied, not performance on random real sites.

**Combined placement.** On these same known cases [combined](outlet-after.json) adds lateral positioning, exact pin equations and the outlet socket constraint for B. All 64 positive examples were recovered, including 32 with the real inlet held. The prior policies together found 32 and 16 respectively. Both versions found zero at zero probes. The prior results plateaued by five probes. Combined found a witness at one final probe per positive case after generating and ranking the linear programs. This is a measure of final probes only. The combined solve did more work per probe. Both times are in the linked summaries.

The new search also found all 32 allowance-only examples separately. All 96 selected routes had at least one exposed length below 1/16″. Python regenerated each route including held ends to within 3 × 10⁻¹⁴″. A separate check rejected all three patterns in the 32 short controls, even with the extra clearance removed. The other 96 remained open under the physical constraint. A scalar inverse calculation confirmed the classification and outward rounding of 384 bounds, with less than one millionth inch excess. These are synthetic regression totals on a deliberately restricted construction, with real fitting pitch and dimensions still unverified.

```sh
npx vite-node scripts/outlet-challenge.ts /tmp/outlet.json /tmp/combined.json combined
npx vite-node scripts/check-outlet.ts /tmp/outlet.json >/tmp/bounds.json
python3 -B scripts/check_outlet.py /tmp/bounds.json
```

## Prospective held-pipe challenge

Search baseline d5afa70. The seed and protocol were declared in [#232](https://github.com/tradesapps/plumbing-planner/issues/232#issuecomment-8206007944) before writing the generator. Seed 2321233 gives 384 synthetic reference solutions, 128 each for direct, A and B. No rejections or retries. CPU replay matched the initial 384 references within 3 × 10⁻¹⁴ inch before discovery. The input SHA-256 under Python 3.12 is 5aecb9b8f5a58cea5d0082e000ce9d2ef6c1d1e74a2660e797ff8c3086dd24f6.

Each case is tested four times. Search takes only the four opening measurements and either no constraint, the actual A arm, the downstream diagonal or offset connector, or the complete 3″ inlet. A held pipe specifies its identity, size and two cut ends as available on a real pin. No numerical route choices are passed. Trials on a given case are paired, not independent. A clearance exception or a budget exhaustion is a miss for recovery. No real-world frequency is inferred from these deliberately planted observations.

```sh
python3 -B scripts/hold_reference.py > /tmp/hold.json
npx vite-node scripts/hold-challenge.ts /tmp/hold.json /tmp/routes.jsonl validate
npx vite-node scripts/hold-challenge.ts /tmp/hold.json /tmp/routes.jsonl run
```

One hundred candidate probes per trial including retries. Run writes one record per trial and invokes the independent Python endpoint replay at the end. To resume an interrupted experiment, use resume in place of run with unchanged source and input.

### Paired result

| Held cut | [Baseline](hold-before.json) | [Use the held direction](hold-after.json) | New selections under 1/16″ exposed |
|---|---:|---:|---:|
| None | 384/384 | 384/384 | 198 |
| A arm | 0/384 | 384/384 | 204 |
| Diagonal or connector | 0/384 | 384/384 | 0 |
| Inlet | 384/384 | 384/384 | 113 |

No budget cutoff occurred. The baseline missed all 768 arm and branch pins before generating even one assembled probe. It never tried the grade already fixed by the known endpoints. The direction-aware search recovered the whole set. Independent scalar replay confirmed every returned route and held endpoint within 3 × 10⁻¹⁴″. On this box the two passes took about 670 and 287 seconds respectively. No wall-clock target follows.

The second column of results measures recovery on the same cases after seeing baseline failures. Distinct sites number 384. Full precision is a deliberate assumption. This test alone cannot establish usability for field dimensions or the quality of the first suggestion. In particular, 515 first choices left less than 1/16″ of exposed pipe somewhere.

### Balancing the connector after placement

Use the trials above with explicit policies and compare each result in order.

```sh
npx vite-node scripts/hold-challenge.ts /tmp/hold.json /tmp/before.jsonl run combined
npx vite-node scripts/hold-challenge.ts /tmp/hold.json /tmp/after.jsonl run roomier
python3 -B scripts/compare_hold.py /tmp/before.jsonl /tmp/after.jsonl
```

On seed 2321233 the [balanced run](hold-roomier.json) preserved all 1,536 first placements. It improved 635. The number with less than 1/16″ exposed dropped from 515 to six. Every selected route was reconstructed in Python. For each of those six cases a separate check found a less cramped alternative in slot two or three by changing bend sides and free grades. In some cases the drops move inside the same openings. These alternatives are separate from the counts for rebalancing. The [viewer](../../docs/pair.md#which-option-leaves-room) lets you compare A-014.

### Transfer to unseen layouts

Seed 2321234 was set before running on these sites. Reproduce by adding `--fresh` to the Python input generator and at the end of both solver invocations in the balancing comparison. Input SHA-256 on this box was `5a0a719e57812004106997ef957d1c7556911560fa823a0101ba2fc12ef5c39a`.

| Same 384 new layouts, four tests each | [Joint search](transfer-before.json) | [Rebalance](transfer-after.json) |
|---|---:|---:|
| First choices recovered | 1,536 | 1,536 |
| Under 1/16″ exposed | 509 | 4 |
| Maximum independent endpoint discrepancy | 2.85 × 10⁻¹⁴″ or less | 2.85 × 10⁻¹⁴″ or less |
| Seconds on this box | 356 | 345 |

No cutoff, 638 improved exposed lengths. This is a change in proposal quality for the first fit on synthetic sites. It does not make a broader range of routings searchable. The trials share a generator and have substantial room inside most holes. Paired tests on the same layout are correlated.

### Rounding and recovery

```sh
python3 -B scripts/survey_reference.py > /tmp/tape.json
npx vite-node scripts/survey-challenge.ts /tmp/tape.json /tmp/tape.jsonl
python3 -B scripts/survey_reference.py /tmp/tape.jsonl
```

Use a new output file for each run. On seed 2321233 keep only the site, a bookkeeping ID and the horizontal and vertical projections from the known start to the hidden A arm stop, rounded separately to the nearest 1/16″. No true endpoint or grade enters the search. [Results](survey.json) in 149 seconds on this box.

* Exact interpretation eliminated all 384 before the first assembly probe. Even in the right topology the tee length and the fall have to agree.
* All 384 true grades were inside their bands. All three probes on all 384 sites gave a nominal fit, with independent replay of all 1,152 witnesses. These are relatively generous bores. The [borderline reading](../../docs/pair.md#when-a-tape-reading-changes-the-answer) gives a different result between the two extremes.
* No midpoint prediction recovered the true end within the numerical pin threshold. The median error was 0.016245″ and the largest was 0.031160″. A compatible prediction can guide a layout but cannot substitute for the actual locked part.

### Holding the pipe between wyes

Starting from seed 2321235, take 384 independently built routes and replace the opening inputs with four paired conditions for each route. The openings are centered on the planted pipe axes to six decimal places. Keep the two endpoints and diameter of the 3″ link between wyes. No grade, connector length, choice of bends or neighboring cut is given to search. Check the reference assemblies first and independently reconstruct all selected results afterward.

| Condition | Diameter of the plate and deck holes | Known route |
|---|---|---|
| Ordinary | 2⅝″ | Full allowance |
| Close | Minimum at the reference grade for the allowance plus 0.002″, rounded up to a millionth | Full allowance |
| Small | 2½″ | Physical clearance only |
| Edge | Minimum at the reference grade for wood clearance plus 0.002″, rounded up to a millionth | Physical clearance only |

Close and edge deliberately exercise a boundary. The decimals control a numerical experiment, with no implied construction precision. No favorable outcome can override another check. The only exception permitted in the last two conditions is less than the requested extra ⅛″ of **diameter**. The 100 candidate limit applies to assembled probes. Linear optimization and inference work are timed separately from the probe count.

```sh
python3 -B scripts/bridge_reference.py > /tmp/bridge.json
npx vite-node scripts/hold-challenge.ts /tmp/bridge.json /tmp/bridge.jsonl run roomier --bridge
```

To compare, use a second output path and add `--infer-link` at the end of the last command. For the fresh seed 2321236 add `--fresh` to both generator and runner.

| Test | [Sampled grades](link-before.json) | [Add inferred grades](link-after.json) | [Inferred, fresh seed](link-fresh.json) |
|---|---|---|---|
| Ordinary | 384 standard | 384 standard | 384 standard |
| Close | 16 standard, 368 exception only | 384 standard | 384 standard |
| Small | 384 exception only | 384 exception only | 384 exception only |
| Edge | 16 exception only, 368 missed | 384 exception only | 384 exception only |
| Seconds | 464 | 455 | 414 |

The 368 allowance-only witnesses on close holes did clear wood. The error was failing to find a better solution on the same site, so relying on those first suggestions could lead someone to make an unnecessary change. There was no cutoff. Every returned witness was rechecked against the original link in Python. Maximum difference between reconstructed and reported endpoints was under 3 × 10⁻¹⁴″. The search never received the planted grades. Centering the holes to six decimal places does favor the extra grade proposal.

For the eccentricity control, add `--grid` to both fresh invocations. Round each center to the nearest 1/32″ instead of six decimal places. For close and edge cases only, add twice the absolute X error before rounding up the diameter. This preserves the planted route's tiny spare. These inputs form a separate test, never a silent relaxation of an existing layout.

[1/32″ grid](link-grid.json) · Recovered the correct class in 1,536/1,536 trials, 491 seconds. On 178 selected routes at least one drop differs from the hole center by more than 10⁻⁸″. The solver can adapt a grade to recenter a pipe when no held branch prevents that change. The paired inputs share the fresh routes. Across both seeds and the grid variant there are 768 distinct underlying layouts.

### A fourth arrangement on the same openings

```sh
python3 -B scripts/four_reference.py > /tmp/four.json
npx vite-node scripts/four-challenge.ts /tmp/four.json /tmp/four.jsonl
python3 -B scripts/four_reference.py /tmp/four.jsonl
npx vite-node scripts/four-challenge.ts /tmp/bridge.json - check-cover
```

The first three arrangements all need at least one straight branch. On each of the three earlier held-link inputs above, the interval exclusion retained every one of the 1,536 known positives. The fourth arrangement has a pair of elbows at each wall, centered drops and A upstream. That pattern was withheld from the earlier search.

Seed 2321237 generated 192 synthetic layouts without rejection sampling. Each has two hole diameters and two direction cases. The reference creates 19 cuts, passes only the bores and the link to the free-direction search, and supplies vent directions for a separate run. It independently regenerates all returned endpoints and, when vent directions are fixed, compares every endpoint to the withheld solution.

| Bore size | Vent axes | First three excluded | Fourth recovered |
|---|---|---:|---:|
| 2⅝″ | Given | 192 | 192 full |
| 2⅝″ | Withheld | 192 | 192 full |
| 2½″ | Given | 192 | 192 with clearance shortfall |
| 2½″ | Withheld | 192 | 192 with clearance shortfall |

[Results](fourth.json) · No cutoff. Maximum independent endpoint error under 3.56 × 10⁻¹⁴″. These 768 trials reuse the same 192 layouts. The first three exclusions are compatible with all these successes because both branches bend on the fourth layout. No inference about reversing the wye order for that fourth pattern, installation order or field fit follows.

### A glued drop can be off center

Use fresh output paths. The input uses the same 192 fourth-layout routes. For both diameters, shift B’s plate and deck bores together by 1/64″, alternating directions. On odd rows also shift A’s bores the other way. Keep the original link, B drop and any shifted A drop at both of their real endpoints.

```sh
python3 -B scripts/four_reference.py --hold-drop > /tmp/held.json
npx vite-node scripts/four-challenge.ts /tmp/held.json /tmp/held-out.jsonl
python3 -B scripts/four_reference.py --hold-drop /tmp/held-out.jsonl
```

[Before](fourth-held-before.json) at 245365a with the updated test harness, the fourth pattern centered each drop and missed 768/768. [After](fourth-held-after.json) the search uses the actual axis of a held drop. It found 384 full fits and 384 exceptions for the specified opening allowance. All match the expected class. Python replay checked the complete set of 19 cuts. These are regression and sensitivity checks, with no independent field sample.

### Contact controls with known obstructions

```sh
python3 -B scripts/drop_reference.py > /tmp/faces.jsonl
npx vite-node scripts/drop-challenge.ts /tmp/faces.jsonl /tmp/face-results.jsonl
python3 -B scripts/drop_reference.py /tmp/face-results.jsonl
python3 -B scripts/drop_reference.py --sensitivity
```

Fix the bridge and B’s drop in the 192 standard-bore layouts. A stays centered. Move both B hole centers together, with the diameter unchanged. Tape cases use 17 positions from −⅛″ to +⅛″ in 1/64″ steps. Edge cases use positions 0.000002″ to either side of each physical and allowance boundary in each direction, rounded to 0.000001″. Repeat with both vent axes supplied and again with both withheld. Python projects the actual held pipe onto Y = 1.5″ and −0.75″ and compares the outer edge on each face to the opening. The application uses the common midplane. Python reconstructs each successful route including each flagged allowance shortfall.

| Design | Full allowance | Clears wood only | Hits wood | Trials |
|---|---:|---:|---:|---:|
| Tape, both direction settings | 1,152 | 3,072 | 2,304 | 6,528 |
| Edge, both direction settings | 768 | 1,536 | 768 | 3,072 |
| Total | 1,920 | 4,608 | 3,072 | 9,600 |

[Results](drop-boundaries.json) · Zero class mismatches or cutoffs. Peak difference in radial margin below 3.5 × 10⁻¹⁵″. Peak endpoint discrepancy below 3 × 10⁻¹⁴″. Solver run 346.9 seconds on the shared test machine. These tiny numbers check agreement of calculations using the same dimensional assumptions. They say nothing about the precision of a real hole.

[Measurement sensitivity](drop-uncertainty.json) · Count each tape position once, without doubling for vent settings. At ±1/32″ uncertainty in the common X center, only 384 of the 1,152 nominal collisions persist throughout the measurement interval. The other 768 need a better reading. A further 768 positions that nominally clear wood could overlap. Of all 576 nominal full fits, every one remains clear of wood, and none is guaranteed the entire extra allowance. The 3,264 positions reuse just 192 pipes and are deliberately close to the transition. These fractions must not be read as field probabilities.
