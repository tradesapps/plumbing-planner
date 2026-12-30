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

## Check between the marks

Open `/studs.html?case=gap` and try **Pipe alone**. All nine cuts on the 1/16″ grid clip wood. A 4.59375″ cut clears by about 0.000021″ on the exit face of stud 3. No cut in this interval retains the extra diameter. The difference is far below field reading precision.

Try `/studs.html?case=extra` and choose **Full allowance**. None of the marks retains the full allowance. The same 4.59375″ cut does, with about 0.001″ remaining. In this second example the stack shifts −1/128″ and the last hole is 5/128″ shallower. Each preset sets both control values before testing. For an exclusion, choose **⅛″ deeper**. Under **What changes?** choose a single check to see how a budget stop leaves lengths unresolved.

These are deliberately selected synthetic cases. They illustrate two ways a discrete search can miss a route, without estimating how often it happens in practice. The nominal control uses a rigid 323 seated into a 601, fixed A/A rolls, one fixed upright, free branch height, and the three existing holes of this example. The length interval is closed, 4⅜″ through 4⅞″. Each calculation is for the displayed input values.

### How a range is excluded

The interval calculation bounds the two wall coordinates of the pipe axis at each stud face over a whole range of cuts. In a unit direction n in that face, the projected pipe radius is r × √(1 + (n · u / ux)²), where u is the pipe direction and ux its component across the wall studs. The production test uses the direction from the hole center to the pipe center. If even the lower bound on center distance plus that projected radius exceeds the hole radius, the entire range is excluded. It also checks necessary wall-depth limits on the receiving elbow and barrel. Every remaining interval needs a passing full assembly or further subdivision. Unchecked or ambiguous intervals preclude an exclusion. The first length found is not optimized.

The Python verifier independently computes yaw using bearing intervals. It uses fixed projection directions chosen separately for each box. On the 63 previous layouts plus three targeted cases, checking both physical OD and OD plus allowance gave 45 independently replayed examples and 87 exclusions in 389 independent interval checks. Two examples passed where all nine marks missed their requested target.

```sh
node_modules/.bin/vitest run tests/pass/post-range.test.ts
node_modules/.bin/vite-node scripts/post-range.ts | python3 -B scripts/post_range_check.py
```

The independent interval test uses mpmath. Both tests take the reference bore centers and held riser endpoint as input.
