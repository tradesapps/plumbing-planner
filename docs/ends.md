# A path around the ends

The [crossing](crossing.md) needs the existing bores. Does that tell us anything about routes that avoid some or all of them?

## Separate the ways through the framing

Use a 2″ gravity branch, one straight bore per recorded joist, a parallel graded 3″ main, no travel above the framing, no new holes and a **post-trap** start on the shower side of the first joist. Depth increases down from the joist tops. The centerline must lose at least the entered grade times the plan length downstream, including the virtual runs to a fitting intersection. Consider the first crossing of each separating joist center plane. By continuity the crossings occur in order even if the pipe doubles back. At each, allow one of four regions.

- **B** inside the recorded opening. Plain pipe occupies the wood. A round OD disk must fit even before accounting for tilt and thickness.
- **N** around the end at station zero.
- **F** around the other end at the entered joist length.
- **U** below the joist. For this exclusion even zero OD is allowed there.

No body is allowed to tunnel through wood by placing its virtual corner there. Paths outside this gravity and crossing model need their own checks. The trap itself is upstream of the start. A trap that crosses a joist, a previously unknown opening, a different main or grade, a pumped branch or a change to the structure all change the question.

Three joists give 64 patterns. For each, test the fall required to reach the downstream tip of the main. Any earlier successful tie can continue along that main. Also test every anchored subpath from an opening or the start to a later opening or the tip, and the depth of any underside crossing. Allow the entire entered disk for a free starting position in plan, even the portion that would be on the wrong side of the joist. This deliberately makes exclusions harder. A surviving pattern still needs an assembly. The budget is 1,024 patterns. Report any others as untested.

For transverse spacings dx and longitudinal shifts dz, choose any q in [−1,1] on each leg. Its plan length is at least

    dx √(1−q²) + q dz

where x increases toward the main. Sum. At an internal window the coefficient of z is the preceding q minus the next q. Minimize each term separately over its window. At an unbounded adverse end fall back to transverse distance. A visibility graph through active window edges gives useful directions. Only the independent lower bound with outward-rounded interval arithmetic enters the exclusion. Even a poor graph choice gives a safe, possibly weaker result. To use nominal opening centers or the start disk center at either end, subtract their maximum plan errors from distance by the triangle inequality. Favor the pipe independently in depth. A positive deficit then excludes that crossing pattern under these assumptions.

## Try a layout without holes in the joists

`src/pass/bypass.ts` uses a straight run parallel to the main, a 321 bend, a diagonal and a reducing 601 wye. The [dimensions](shower.md) are explicit socket-stop hypotheses. The 2″ 321 uses 1.5″ for both legs. For g = grade / 12 let c = 1 / hypot(1,g) and s = gc. Use coordinates across, down and along the main. The parallel axis is (0,s,c). The diagonal has the same s and makes 45° with that axis in 3D. Its downstream component is (cos 45° − s²) / c. Its remaining transverse component fixes the true diagonal length L from the lateral separation. This construction preserves 45° at both joints and uses no angular play.

Moving the wye downstream lengthens the parallel feed by exactly the amount that the main advances. Consequently the necessary feed elevation at any given upstream station is constant. A square 706X with a direction-free inlet then sets the drop by projection. A plumb shower and rigid square trap cannot meet this directly at positive grade. The two dimension sets change shoulder positions. The layout does not rely on socket slack or assume the molded pitch was measured.

Clip wye stations to leave room for all socket stops and lips. Reserve a 3.75″ radius about the turn, a sphere of radius A−B+1.5+2.25 at the wye for end clearance and a further ¼″ to the joist ends. These are illustrative conservative placement screens. The interval is for this construction, not a proof about earlier turns. Missing a screen gives no physical collision proof. By contrast the optional solid header example checks the actual feed centerline against a hypothetical 1½″-thick full-depth block across that bay. Moving the wye does not move the parallel run away from this block.

The local example assumes a ¾″ deck and a centered 2½″ vertical opening at its top. The ellipse test distinguishes the physical pipe from an additional ⅛″ diameter allowance. The shower port is a free pipe end at deck top. A real drain body, trap envelope below the joists, vent takeoff, supports, working space, main access, other bays, permitted holes and fixture directions require verification. A long unvented feed is incomplete. No permission to drill or install follows.

## Reproduce

```sh
python3 scripts/end_controls.py | node_modules/.bin/vite-node scripts/ends.ts --controls
node_modules/.bin/vite-node scripts/ends.ts
node_modules/.bin/vite-node scripts/ends.ts --replay | python3 -B scripts/around_replay.py
node_modules/.bin/vitest run tests/pass/ends.test.ts tests/pass/bypass.test.ts
```

The 768 planted plane tests include every pattern with mixed orientations and grades. Half have an explicit trajectory through the windows, half have too little fall even on the direct line. These test the necessary bounds, not installed pipe. The Python replay constructs headings by bisection and builds from each terminal using the five lengths, checking the two constructions meet. It also checks the deck ellipse, the diagonal across each wood face and the assumed end clearances. Append a local job path after `--replay` to use that section. The CLI tests 101 stations per dimension set with the same default deck and opening.

## Try the section

Open `/ends.html`. Choose **Add header**, move the wye from one end to the other and inspect the feed in **End** view. Then choose **Plumb inlet** and inspect the square trap. Restore **Open end**, compare the two assumed deck openings and export the trial for `python3 -B scripts/around_replay.py file.json`. These exports are centerline trials only. The original drawing is a control. Use **Load a saved job** for a local section with its own deck thickness.

In the lower panel the 4″ free-start trial leaves just FFF in the example. Compare 2″, 4½″ and the actual trial shoulder. This separate test deliberately grants freedom downstream of the trap. It does not change the assembly above it.
