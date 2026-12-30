# Fixed wall and two pinned pipes

Frozen Dec 30 before running discovery on these requests. Run
`python3 -B scripts/freeze_pins.py > /tmp/pins.ndjson` with mpmath 1.3.
The original SHA-256 is `69ce439271d8fa2b2f72b4de07363beea41ba43438349797deb83dde3bc894de`.
Use numeric comparison across platforms for floating point differences.

25 synthetic vent settings × five measurements. Each setting meets all five distinct
lower pipes once. Some installed settings have less than the extra ⅛″ on diameter.
An installed pipe can clear the wood and still leave insufficient allowance.
Depth means added space behind the original 3½″ wall. Seed 5831007.

* Give the solver only `request`. Select both exact stops on A and B at each
  starting pose. Keep B's feed, diagonal, A's riser and six hole faces fixed.
* First hold both. Check the vent stops independently against `expected.ends`.
  Compare the lowest possible added depth at x = 25 and the worst stud margin.
* Release only A and compare 17 marks against subdivision. Check separately
  for the full allowance and bare wood clearance. Independent positive predictions
  supply a trial cut, negative predictions give independent interval box counts
  over the whole 4.375″–4.875″ span for the stated wall geometry.
* Require assembly replay, exact B stops and staged seating for recovered choices.
  Keep unfinished or missed outcomes in the record. Preserve this file unchanged.

These cases vary dimensions of one modeled assembly. They test solver behavior
in this family. They cannot establish field feasibility or a general failure rate.

## Observed results

```
node_modules/.bin/vite-node scripts/pin-trials.ts | python3 -B scripts/pin_trials_check.py
```

| Search | Full allowance | Clears wood only | Blocked within menu |
| --- | ---: | ---: | ---: |
| Both pipes held | 20 | 11 | 94 |
| Release A, 17 marks | 36 | 63 | 26 |
| Release A, include cuts between marks | 64 | 36 | 25 |

All 20 full placements survived. Of the 44 additional full placements,
38 replaced a blocked crossing and six restored missing allowance.
28 full placements and one physical-only placement were absent on the grid.
The 25 remaining failures have independent interval exclusions for bare
clearance in the selected wall and cut range. No unfinished continuous queries.

The checker compared 4,808 evaluated options, including both vent endpoints,
two nominal diameters and the limiting depth. It replayed the 120 selected
full assemblies including repeats across modes. The largest residual in these
checks was below 3e-13 inches. Exception-only choices did not produce exports.

One especially useful example is P02-2. Keeping both pieces blocks the crossing.
Releasing A at marked lengths clears only the wood. The intermediate cut
4.5859375″ meets the allowance. P10-3 clears only the wood even between marks.
