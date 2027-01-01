# End-to-end search baseline

The two terminal-only field inputs were replayed after the reveal at `28d19de76fa9cb04e218ee98a3e37687cc4eba34`, before changing the solver. The original `62b3e20` experiment and all 15 archived sets are separate. Inputs and detailed traces stay private.

| Pass | Result on both cases |
| --- | --- |
| Original intake, unchanged | Seven independent straight recommendations across the two cases. Every one missed at least one specified heading. No joining fittings. |
| Same data with end directions passed to candidate generation | No recommended routes. |
| Native straight tree, fixed diameters and a separate zero-load lower bound | No compatible through-run, so no junction placement trials. |

The old intake measured directions after selection. It never supplied the axes to the new direction checks. Missing fixture loads and an uncertain service also limit comparison. These are search limitations. There is no physical exclusion here.

For the follow-up, count a solution only if every required source connects to the receiver through shared physical nodes. Check positions, orientations, per-section fall, fitting reservations and interference. Distinguish exact geometry, planning exceptions, rejected candidates, search limits and proved exclusions. Record how many distinct fittings, pipe feet and proposed penetrations each alternative uses. A lower model cost cannot establish what a particular plumber would choose.
