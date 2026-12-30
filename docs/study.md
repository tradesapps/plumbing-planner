# When four choices miss · Lane 4 #232

Open [/study.html](../study.html). This controlled variation of the [wall benchmark](wall.md) uses a synthetic site and nominal PVC dimensions. For an immediate comparison choose **Between grades → Options**. Select any row to draw its geometry, including rejected probes. Select **Plate → See section** to see a true-scale slice. **Evidence** distinguishes the search answer from the route on screen. Original sites stay available after a custom trial.

![Floor drop missed between presets](reach/study.png)

* The original four centered wall grades all miss with Ø2.570″ vertical bores. At 0.360″/ft the diagonal falls 0.254512″/ft and the limiting spare radius is 0.000688″ after the extra ⅛″ of diameter. A supported geometric example can be a poor field choice.
* With the original Ø2.500″ bores, a pipe clears at ⅜″/ft but the requested extra diameter cannot fit anywhere in this pattern. **Allowance short** requires all other modeled checks to pass. No requirement is waived. A physical overlap, insufficient drainage slope or axis conflict remains blocked.
* **Offset holes** moves the plate bore 0.055″ left of the deck bore, keeping both diameters at 2.625″. The best-centered X at Y 0.375″ becomes 23.9725″. Inspect both layers.
* **Small joist bore** and **Plumb drop** exclude this assembly for different reasons. A smaller bore than the main OD obstructs the main. A rigid 90° sweep from a plumb drop gives zero outlet fall. Different main routes or bend combinations could change these answers.

## How far a negative reaches

Use the same coordinates, free terminal directions, unverified outer bodies, grade assumptions, PVC 300, 304, 401 and 601 dimensions and limitations as [#231](wall.md). No tolerance is added to the joints. The continuous study holds the main, wall plane, openings and fitting pattern fixed. It varies wall fall from ¼″ to ½″/ft and permits any in-plane drop center through the two openings. Orientation changes at the stub and vent are allowed. This is a local test, with no trap, fixture body, structural permission or code evaluation.

For wall grade G in inches per foot, g = G/12. The branch falls along the vector (x, −gx, z) of unit length with x fixed by the 45° wye. The 1:48 branch minimum reduces to 2305G ≥ √2(576 + G). Given this minimum, the four bore faces permit intervals in drop X. For pipe diameter D (add 0.125″ when required), the opening diameter needed is D√(1+g²) + max(1.5g, offset, 2.25g − offset). The face at the plate/deck joint belongs to both bores. With independently uncertain bore centers of ±e along X, a fixed route loses e of worst-case radial allowance. Neither fitting shape nor installability follows from these opening calculations.

The viewer uses floating point to locate witnesses. Each checked probe also undergoes a separate cut-end reconstruction. A negative requires a different check. The exported certificate tiles the entire grade domain with dyadic intervals. Each is rejected using integer comparisons of the largest available width against the smallest projected diameter, the branch grade limit, or a fixed obstruction or axis constraint. Verification checks coverage, order, scope and every inequality. The **reserve** scope rules out the full allowance only. **Physical** here means exclusion under the pattern’s hard geometry and grade assumptions. An unsettled cell, conservative separation check, failed pin or spent probe budget by itself leaves an open question.

## Reproduce

Run from the checkout after npm ci. Use any of narrow, existing, eccentric, wider, shallow or plumb to generate a record. Alternatively use **Export** and audit that file.

```sh
npx vite-node scripts/study.ts narrow > /tmp/narrow.json
npx vite-node scripts/study.ts /tmp/narrow.json
npx vitest run tests/study tests/wall.test.ts
```

The command recomputes the search from site inputs, checks proof bands, reconstructs selected stops and compares them with supplied ends. It reports both the overall answer and the selected status. Cached probe summaries are informational. Counts describe tested positions only. A nominal fit confirms one possibility under the stated assumptions. Establishing how often this transfers to real plumbing requires measured examples outside this test.
