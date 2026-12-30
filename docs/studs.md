# A pipe that clears only when the holes move

Open `/studs.html`. The first view starts with a 4 11/16″ connector and a synthetic discrepancy. Only the third hole is 3/32″ farther into the wall than drawn. Its entry face clips the pipe by 0.00173″ in the model. If we proposed new centers automatically, the app would show the full ⅛″ extra diameter allowance.

Select **10/16** to reduce the connector to 4⅝″. The pipe now clears that same hole by about 0.00201″ radially. It still falls 0.0605″ short of the extra radial target. The tiny difference is worth surfacing as a measurement question, not an instruction to cut. Choose **As drawn** to return the last hole to its original depth. At this setting the full allowance is present. Shift the stack by +3/64″. The exit bend envelope now conflicts with the wall even though all six faces still clear physically.

## What moves

The template uses the [upper Revit 323 and 601 assembly](sweep.md), two A rolls, 4⅝″ connector and a stack center 1.53125″ from the face. This is a deliberately offset depth on the synthetic control. Fix the three 2⅛″ bores on the midplane crossings of that route, then enter the last-hole discrepancy once. Changing the first cut or stack depth leaves those openings and both riser endpoints alone. The straight pipe changes length and direction. The 601 height can change. The **new holes** readout is a separate counterfactual. It never replaces the fixed centers in the exported trial.

Each signed gap is radial. The physical test uses 1.900″ OD. The extra test uses 2.025″. A plane through the post normal to X cuts the pipe in an ellipse with radii r and r/|ux|. Its center translates linearly as X changes, so convexity puts the greatest distance from the drill axis at one of the two faces. The small diagram draws the hole, pipe and allowance in the same proportions. Read the numbers for subpixel differences.

## Verification

Seven stack shifts by 1/64″, nine last-hole shifts by 1/32″ and nine connector marks by 1/16″ give 567 related trials. Eleven retain the extra margin, 106 clear only the pipe and 450 fail a modeled condition. Of the failures, 288 would pass the full check with fresh centers. This is a sensitivity comparison. It covers one arrangement with fixed roll choices, not the space between marks.

The Python audit maximizes the pipe support in world coordinates over the directions in each face. It checks 6,804 margins against the ellipse solver, verifies that the six face centers remain constant for each last-hole reading and reconstructs all 117 positive or allowance-only assemblies. A stored trial can be replayed without the browser.

```sh
node_modules/.bin/vitest run tests/pass/fixed-posts.test.ts
node_modules/.bin/vite-node scripts/fixed-posts.ts | python3 -B scripts/fixed_posts_check.py
python3 -B scripts/head_replay.py Reach-locked-openings.json
python3 -B scripts/studs_viewer_check.py http://localhost:3000/studs.html
```

No actual surveyed holes, structural approval, verified fitting shells or plumbing approval are implied. The inclined shower and other lower assumptions remain unchanged.
