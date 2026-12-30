# Can we remove both small-angle inlet bends?

Open `/direct.html`. The shower center at the top of the deck, main and framing stay fixed. Switching the setup **replans** the lower path, including the vent opening and wye station. There is no socket play. The diagram exaggerates angles. The 3D assembly uses the actual modeled axes.

At ¼″/ft the pitch angle is atan(1/48), about 1.19349°. Four choices make the missing field information visible.

| Shower | Trap | Result under the stated assumptions |
| --- | --- | --- |
| Plumb | Square, direct | The flow must turn 88.80651° but the part turns 90°. No direct connection. The red pipe ends on the plumb line beside the inlet of the proposed square trap. |
| Inclined by 1.19349° | Square, direct | The outlet must actually point in the required direction. For a ¾″ deck the axis moves 1⁄64″. A 2½″ opening passes the physical test but is about 0.0318″ short of the extra diameter. |
| Plumb | Pitch built in | The two **outward** port axes must be 91.19349° apart. That gives the required flow turn. This is a hypothetical requirement, with no verified molded pitch. |
| Plumb | Square with two 326 bends | This is the [earlier solution](return-wall.md) with a single 321 above the plate. It still requires 22½° parts. |

There is no evidence from the 706X lookup dimensions alone that the second or third row matches an installation. A local file gives a position, not proof of a port direction. A conventional rigid plumb shower and direct square trap cannot be counted under those rows. A larger hole cannot change an axis.

## Construction

For each direct hypothesis the shower fixes the initial point. Move along the specified inlet by an unknown distance to the trap's virtual corner. Move along the graded drain by the selected outlet takeoff and an unknown arm length. The sweep positions and diagonal travel change affinely while the return is on the same side of the main. Solve two linear equations, the main tie-in elevation and the Z position where the angled vent crosses the middle of the deck plus plate. Reject residuals and recheck cuts, trap envelope, sweeps and obstructions. Use the back of the wall and space beyond the joists assumed by the reverse trial.

The vent turns upward via one 1½″ 321 bend. For a 45° actual turn the takeoff must roll 44.987566° about the graded drain. The view uses the positive sign. The command tests both signs. The plumb deck hole is centered at the top, so the required diameter for pipe envelope D at angle β is D / cos β + 2 × deck thickness × tan β. This is a different test from centering the cylinder halfway through the deck.

The trap low point and body radius remain envelope assumptions. The hypothetical pitched version uses vertical inlet dimensions and the selected reach along the graded outlet. No manufacturer geometry was changed. The display stops at the open vent end. It grants no venting, structural, installation or drilling approval.

## Replay

```sh
node_modules/.bin/vitest run tests/pass/direct.test.ts
node_modules/.bin/vite-node scripts/direct.ts | python3 -B scripts/riser_replay.py
python3 -B scripts/riser_replay.py Reach-inlet.json
python3 -B scripts/direct_viewer_check.py http://localhost:3000/direct.html
```

The command tries four port assumptions, both data sources, two roll signs and three hole sizes. Of these 48 example comparisons, 22 produce conditional geometry. These include setups with a lost allowance, a hypothetical port direction, or the small-angle exception. They do not count as strict solutions for a measured site. The replay reconstructs the shower line, lower assembly, deck clearance and uphill turn from the chosen lengths.
