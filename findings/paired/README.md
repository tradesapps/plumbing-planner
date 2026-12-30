# Lane 4 paired challenge · #232

The [protocol](https://github.com/tradesapps/plumbing-planner/issues/232#issuecomment-8204797739) was recorded before the first run. The baseline solver is frozen at `2a14051f15f8c76f94b026d9b8cd8c18db1af634`. Run the following in a checkout containing the scripts with npm dependencies installed. The commit introducing this file has the same solver as the frozen baseline.

```sh
python3 scripts/pair_reference.py > /tmp/known.json
npx vite-node scripts/pair-challenge.ts /tmp/known.json /tmp/recovered.json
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
