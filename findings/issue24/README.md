# Measured bathroom · criterion 1

**Rejected for ABS and PVC.** The hand-built [yellow chase trial](yellow-chase.json)
has one violation in each material. Search remains untested under the
[session stop condition](https://github.com/tradesapps/plumbing-planner/issues/24#issuecomment-8089524639).
This result says nothing about exhaustive infeasibility or field approval.

## Reproduce

Use the [checker at fcc2116](https://github.com/tradesapps/plumbing-planner/commit/fcc21160351c926775c80e9cdb031ed423cf8cb1)
and the [measured job](../../tests/fixtures/thomas-bathroom-2026-12-08.json).
In the Lane 3 viewer, import this directory's JSON. Inspect fixture-2 and the
stack chase. The wrapper includes the trial site. Material comes from the job.
The test checks both materials through the viewer's inspection function and
compares each with direct replay against an independently adapted site.

```sh
npx vite-node scripts/measured-proof.mts
npx vitest run tests/lane3-measured-stack.test.ts
```

The [builder](../../scripts/measured-proof.mts) generates the trial from hand-placed
fitting centers. It does not call search or read a previous route. Passing the
regression tests means the rejection is reproducible.

## Hold the site fixed first

The adapter creates openings at the stack in the bottom and two top plates.
The 2.375″ diameter at z = 0 extends 1.1875″ past the z = 0–3.5″ wall.
The checker [checks every plate opening](../../src/lane3/port-network-checker.ts#L1086)
even when no pipe uses it. A move leaves the original in place. An enlargement
must contain it. The measured job forbids the only modeled remedy, a covering
wall chase. Changing a drain path cannot remove these three violations.

| Four-fixture control | ABS violations | PVC violations |
|---|---:|---:|
| Saved shared-drain on unchanged site | 16 | 17 |
| Same route plus a covering chase, permission off | 17 | 18 |
| Same route plus the same chase, permission on | 11 | 12 |
| Hand-built trial with permission on | 1 | 1 |

The middle pair isolates the permission flag. Enabling it clears the permission
error, the three plate findings and two pipe breakouts. The saved negative
control and original job are untouched.

## Hand-built trial

Only the trial site's `allowBumpOut` changes. The 3.5″ chase costs 450 in
planner weights. Priced changes total 1,265, excluding pipe and fitting costs.
The stack remains at (52, 0) in plan. The main runs from (54, −6, 72) to
(54, −9, 216). The lavatory uses its allowed 3″ shift to x = 61. The WC,
shower and washer outlets stay fixed. Both wall fixtures have graded arms
before the dry takeoffs and headers draining back at ¼″ per foot.

The shower runs at z = 30. The lavatory joins at x = 68.5 before the combined
drain crosses joist 4. The six shared 2″ pieces are drains with supplemental air.
Hole 2 grows to 3.5″ and hole 3 to 3.25″, each with a yellow metal bracket.
Hole 4 grows to 2.875″. Each enlargement contains the original. No new joist
bores. The washer joins downstream at z = 87. The WC subfloor opening grows
concentrically from 3.625″ to 4.125″ for the 3.931″ hub. The fitting audit
flagged intrusion into the original opening for PVC.

Both replays give 13 review findings (10 wet-vent findings, two brackets and
one chase), 18 warnings and zero unsupported rules. Neither fitting audit
reports a blocker. The tightest exposed pipe is the WC approach, 0.32260″
against a 0.25″ minimum. The takeoffs and stack tee still need fitting selection.

## Why the WC fails

The [trap-arm check](../../src/lane3/port-network-checker.ts#L1405)
starts at the WC outlet because the WC has an integral trap and no separate
P-trap. It sums pipe fall through the first wet junction.

| Point | x | y | z |
|---|---:|---:|---:|
| WC outlet | 54 | 0 | 16 |
| Closet bend | 54 | −4.769466 | 16 |
| First wet wye | 49 | −5.180811 | 34.75 |

The vertical drop alone exceeds 3″. The two graded legs add 0.411345″.
Moving just the wye closer cannot fix this. With the current hub model a 3″
long sweep first needs at least 4.000″ ABS or 4.0625″ PVC plus 0.25″ of
exposed stub. Even a direct 3×2 dry takeoff on the vertical drop would need
2.875″ + 0.25″ = 3.125″ before considering its vent path. These bounds apply
to those assemblies. They do not exclude every possible topology.

**Smallest next decision.** Confirm the WC measurement endpoints for a closet
with an integral trap. Check a single flange, bend and vent against the intended
rule before authorizing another bathroom run. No extra trap or changed datum
was inserted to shorten the measured path. Separately, Thomas still needs to
confirm whether z = 0 is the actual stack center. No other stack position was
tested.
