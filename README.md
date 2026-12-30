# Reach · Lane 4 experiment

Run `npm ci` and `npm run dev`. The root page is the 3D assembly lab. Try these examples in separate tabs. They keep their own saves.

| Start with | Open | What to try |
| --- | --- | --- |
| Three exclusions and a fourth solution | `/pair.html?case=scope` | [Keep the same main segment, holes and vent axes. Try bends on both sides.](docs/pair.md) |
| A glued drop | `/pair.html?case=glued` | [Compare fit, shortfall and contact with measurement uncertainty.](docs/pair.md#one-held-drop-three-hole-centers) |
| A missed grade | `/study.html` | [Find a fit between four presets and check the limits of a negative.](docs/study.md) |
| Wall lavatory | `/wall.html` | [Trace the drain, inspect the openings and hold an arm while the wye moves](docs/wall.md). |
| Floor shower | `/?demo=shower` | [Inspect the original holes, then hold all three fitting angles rigid](docs/shower.md). |
| Hold a vent stack | `/?demo=shower&vent=return` | [Keep a stack pipe fixed and try two vent paths](docs/shower.md#hold-the-stack-pipe). |
| Catalog vs Revit | `/?demo=bim` | [Inspect the two ABS elbow layouts and download an inch-scale DXF](docs/reach/bim.md#measure-the-construction). |
| A real elbow pair | `/?demo=bench` | [Compare dry and full-depth positions in 3D](docs/reach.md#compare-in-3d) or [print two worksheets](docs/reach/bench-sheets.pdf). |
| Check the same pair twice | `/?demo=bench&case=compare` | [Test movement without assuming socket depth](docs/reach.md#compare-two-setups). |
| A suggestion to keep | `/?demo=remainder` | [Place a 7″ connector, pin it, reload, and solve only the last roll](docs/reach.md#pin-and-solve-the-rest). |
| A missed point | `/?demo=single` | [Compare the best connector and outlet cuts at different tape spacings](docs/reach.md#compare-single-cuts-in-3d). |
| A loose pipe and a glued elbow | `/?demo=place` | [Place a 7.502″ cut, inspect its insertion, then try 7″](docs/reach.md#place-a-pipe-in-3d). |
| Two possible finishes | `/?demo=choose` | [Pin only the bend, save, then choose between 7″ and 7½″](docs/reach.md#pin-now-and-decide-later). |
| A trap and two elbows | `/?demo=trap` | [Compare the two paths at 65° and pin a piece](docs/reach.md#seeing-both-paths-together). |
| Your own assembly | `/` | [Inspect socket stops](docs/reach.md#look-into-a-fitting), [finish a fixed elbow](docs/reach.md#fit-pipe-to-a-fixed-elbow-in-the-lab) or [solve from the first bend](docs/reach.md#finish-from-a-fixed-first-elbow). |

The assembly lab models nominal 2″ ABS parts. The floor shower experiment also has a 1½″ vent and 3″ main. See [dimensions and limits](docs/reach.md#dimension-audit) before using the measurements.

**Explore 75 pairs of tape marks** at **/?demo=grid**. [Try the widest allowance, pin one elbow and choose a second turn](docs/reach.md#exploring-the-tape-grid).

**Recover a missed pair** at **/?demo=recover**. [See the fit that all 182 samples missed, explore a wider range and keep one elbow](docs/reach.md#recover-a-missed-pair-demo).

**Try pinning the first elbow** at **/?demo=fall**. [Fix a rising connector, then change only the second turn](docs/reach.md#pin-and-retarget-demo).

**Try cuts and rolls together** at **/?demo=marks**. [See why the combined errors miss](docs/reach.md#cut-and-roll-demo) even when the separate checks pass.

<details>
<summary>More experiments and walkthroughs</summary>

- **Try recovered pair** [recovers a match missed by every sampled roll](docs/reach.md#recovering-a-pair-from-the-outlet).
- [Sweep the first elbow](docs/reach.md#moving-both-elbows-together) with a chosen second setting.
- [Check between samples](docs/reach.md#checking-between-samples) to see how much first-roll travel a changing second setting can recover.
- [Check how roll errors affect fall](docs/reach.md#fall-under-roll-error) even when the end still matches.
- [Preview a different second setting](docs/reach.md#correcting-the-second-setting) to restore fall under roll error.
- [Narrow the turn range](docs/reach.md#keeping-both-fall-and-outlet-through-errors) to keep both outlet and fall under error.
- [Find connector tape marks](docs/reach.md#checking-connector-marks-for-fall-and-end) that keep both constraints.
- [Try both tape marks together](docs/reach.md#trying-both-tape-marks-under-error), then pin the first elbow and repeat.
- [Compare roll allowances](docs/reach.md#comparing-the-five-roll-allowances) on verified tape pairs.
- [Search the full tape grid](docs/reach.md#searching-beyond-the-six-nearest-pairs) to test alternatives outside the shortlist.
- **Sampled matches** [checks both elbows against a saved end and grade](docs/reach.md#sampling-both-rolls-against-the-remembered-end).
- **Also match remembered end** [intersects fall and landing limits at a fixed first roll](docs/reach.md#combining-fall-with-a-remembered-end).
- **Map both** [finds alternatives when the connector rises](docs/reach.md#mapping-two-rolls-by-fall).
- **Find roll intervals** [keeps the connector and outlet falling while you try a turn](docs/reach.md#rolling-the-exit-with-a-minimum-fall).
- **Print accepted wraps** [gives two full-size strips with a scale check](docs/reach.md#printing-the-accepted-wraps).
- **Compare tape marks** [finds a pair that fits when independent rounding misses](docs/reach.md#trying-both-wrap-marks-together).
- **Measure around the pipe** [transfers each elbow angle to a tape mark](docs/reach.md#measuring-around-a-straight-pipe).
- **Elbow marks** [shows which way to turn each bend looking downstream](docs/reach.md#reading-the-bend-direction).
- **Compare plans with errors** [checks alternative pairs on the same cuts](docs/reach.md#comparing-more-than-one-pair-per-cut-set).
- **Find cut allowance** [brackets the common error on each free cut](docs/reach.md#finding-the-cut-allowance).
- **Saw and elbow setting error** [checks cuts and angles together](docs/reach.md#including-saw-error).
- **Cuts + rolls** [finds tape and elbow marks that work together](docs/reach.md#choosing-cuts-and-rolls-together).
- **Setting error on both elbows** [checks two imperfect angles together](docs/reach.md#checking-simultaneous-setting-error).
- **Elbow marks** [finds pairs on whole-degree marks](docs/reach.md#choosing-both-angle-marks).
- **Check between rows** [bounds the working range when the target moves](docs/reach.md#checking-between-rows).
- **Map both rolls** [finds combinations with every cut held](docs/reach.md#mapping-both-rolls-with-fixed-cuts).
- **Try 91°** [checks a marked angle inside a verified window](docs/reach.md#trying-an-angle-inside-a-window).
- **Aim at remembered end** [recovers the free turn after a connector pin](docs/reach.md#aiming-a-remaining-dry-joint).
- **Roll allowance** [identifies the joint with the least angular room](docs/reach.md#roll-allowance-at-a-dry-joint).
- **Tape marks and outlet shift** [measures how rounding each cut moves the outlet](docs/reach.md#tape-marks-and-outlet-shift).
- **Vary trap link** [uses the full connector with different outer cuts](docs/reach.md#keeping-the-entire-connector).
- **Find other cut lengths** [compares working space and stock at the same fixed pipe end](docs/reach.md#finding-the-connector-length).
- **Add trap → Fit a cut to a fixed pipe end** [finds two trap headings for the same point, direction and cut](docs/reach.md#matching-a-pipe-with-a-known-cut).

- **Add trap → Reach a point → Load 5″ example → Explore trap turns** [compares two paths at the same heading and cut](docs/reach.md#turning-the-trap-with-a-known-cut).
- **Reach a point → Connector cut → Explore first roll** [finds placements for a loose piece before pinning](docs/reach.md#using-a-loose-connector).
- **Try rolled → Pick part** [selects a pipe in 3D for inspection and pinning](docs/reach.md#pick-a-part-in-3d).
- **Reach along a line → Load grade example** [compares geometry with a minimum fall per foot](docs/reach.md#minimum-fall-on-a-target-line).
- **Straight pipe grades** [flags rising and level pieces in each preview](docs/reach.md#straight-pipe-fall-and-grade).
- **Apply fit and pin a part** [adopts a suggestion and holds the piece you choose](docs/reach.md#pinning-part-of-a-suggestion).
- **Reach a point → Explore first roll** [finds the roll ranges that reach one fixed point](docs/reach.md#first-roll-ranges-for-one-point).
- **Reach along a line → Find stretches** [shows where the outlet can land and how a pin changes its range](docs/reach.md#reaching-a-line-after-the-first-elbow).
- **Reach a point · direction free → Preview point** [holds the first elbow and calculates the outlet direction](docs/reach.md#reaching-a-point-after-the-first-elbow).
- **Accepted cut list** [shows what remains to cut after marking a pipe installed](docs/reach.md#accepted-cut-list).
- **Add trap → Try rolled → Remember target → Cancel** [keeps one outlet for later comparisons](docs/reach.md#remembering-the-same-outlet).
- **Add trap → Try rolled → Explore trap rotation → Search between samples → Improve shortest piece** [compares the tightest gaps at one fixed end](docs/reach.md#choosing-an-exact-heading).
- **Add trap → Try a fit missed by ¼° steps → Search between samples** [finds a narrow heading range](docs/reach.md#finding-a-fit-between-samples).
- **Add trap → Try rolled → Explore trap rotation** [compares different trap headings](docs/reach.md#comparing-free-trap-headings) at one fixed outlet.
- **Add trap → Trap → Pin → Try 4″ × 14″** [holds the trap and solves three cuts](docs/reach.md#solving-from-a-fixed-trap). Move the slider to try another position.
- **Try rolled** shows [two pairs that reach the same tilted outlet](docs/reach.md#rolled-offsets-between-nonparallel-ends). Compare cuts and rolls before applying a fit.
- **90° corner** lets you [slide two 45° elbows around a fixed turn](docs/reach.md#right-angle-turn-with-two-45-elbows) and maximize the shortest exposed pipe.
- **Try 4″ × 14″** without a trap compares [two cuts for the same pipe end](docs/reach.md#fixed-pipe-end). Turn on **Slide bends between fixed ends** to [move the pair without changing either endpoint](docs/reach.md#sliding-an-offset). Apply a fit, pin the first elbow and try **Compare with outlet pipe → Extend 1″**.
- **Roll × gap** maps sampled outlets with the first elbow free.

</details>

[Dimension audit, interactive walkthrough, command replay and limits](docs/reach.md) · [Issue #28](https://github.com/tradesapps/plumbing-planner/issues/28)

![Roll and gap samples for two 45° elbows](docs/reach/surface.png)

This branch starts at 687189a. The following notes describe the historical planner at **/classic.html**.

# DWV framing planner

A browser tool for laying out a residential drain-waste-vent run through wood joists and studs. It is aimed at the choice that costs the most time on a remodel: **which route drills the fewest holes and still drains and vents**.

The sample is a hall-bath wet wall. The studs and the joists are on grids 4 inches apart. A 2 inch washer drain falls through the joists with **0.30 inch left** in the bore window. Its vent crosses back over that drain under the joists with **0.30 inch** between the outsides, then rises in the wall. Lavatories leave both faces of the wall, a water closet turns down in the joist bay, and a tub offsets through one joist into a wye on the stack.

This is layout guidance. It is not a code ruling and it is not an engineering stamp.

## Run it

```bash
npm install
npm test
npm run dev
```

Open /classic.html on the URL Vite prints. The sample project loads on its own.

- **Save locally** writes the project to `localStorage`.
- **Export JSON** / **Import** move a project between browsers.
- The optional save server is separate. The app works with it turned off.

```bash
npm run server
```

That listens on `127.0.0.1:8787`. Start Vite with `VITE_SAVE_API=http://127.0.0.1:8787` and **Save to server** will POST the project. Saved files land in `server/data/`, which is gitignored.

`npm run build` typechecks and writes `dist/`.

## What the screen is for

**Route scores.** For each fixture run the planner tries a few polylines: the route you drew, a path through the studs, a path under the joists, and a detour across extra bays. The score is holes first, then fittings, then pipe length. A route with a hard failure ranks behind a route that passes. The recommended path is drawn dashed when it is not the one you drew.

**Slope budget.** Each horizontal drain is checked against the vertical room it has. On a joist bore that room is the solid-sawn window: 2 inches off the top and the bottom, with the hole diameter included. The spare is that window minus the fall the slope requires. The washer line is the tight one.

**Crossings.** Pipes that pass near each other are checked with the real outside diameter. Closer than 1/4 inch is a warning past the layout allowance; an overlap fails. A branch that ends on another pipe is a joint, not a crossing. Vents are also checked for grade back toward the drain, and for a horizontal offset below 6 inches over the flood rim.

**Hole schedule and parts.** Every bore lists its member, diameter (pipe OD plus 1/8 inch), offset, and the wood left at the edges. The parts list counts fittings and cut length. Prices are a PVC shelf reference. See below.

The 3D view colors bores green, amber, or red, and marks a tight crossing in magenta. Fittings are spheres at the center of the turn. The molded shape of a tee or a bend is not drawn; the schedule uses catalog center-to-end lengths.

## Checks

Rules are small functions. Each hit carries an id, the profiles it applies to, a section number, pass / warn / fail, and a paraphrase. The section citation is a number only. The text is not copied from a code book.

The default profile is the **2021 Uniform Plumbing Code as adopted in Washington** (WAC 51-56, effective March 15, 2024). An IRC / IPC profile is included for slope, fittings, and trap-arm distance. Where that profile reuses a UPC table, the hit is marked unverified.

Plumbing checks in this build:

- Minimum slope. UPC keeps 1/4 inch per foot. Only 4 inch and larger may drop to 1/8 inch per foot when 1/4 is impractical and the authority agrees. A 3 inch line at 1/8 inch per foot fails on the Washington profile.
- Drainage fixture units against the horizontal and vertical caps used here, including the note that a 2 inch drain does not take a water closet.
- Trap arm length, measured along the pipe from the start of the run to the vent connection. A water closet uses the 6 foot limit.
- Which fitting the turn is. A sanitary tee is for a horizontal branch into a vertical barrel. A single 90 on a flat drain fails. Vertical into horizontal prefers a wye or a combo; a long-sweep 90 stays a warning because that section does not name it. The water closet uses a closet bend.
- Vent grade (the vent may not fall as you walk away from the drain) and the low horizontal offset.
- Vent size: at least 1-1/4 inch and at least half the drain it serves.

Framing checks are separate and run on both profiles. They follow the residential boring rules: solid-sawn joist holes at most one-third of the depth and at least 2 inches from the edges and from each other; stud bores at most 60 percent of the depth and at least 5/8 inch from the edge, with a warning over 40 percent on a bearing stud; a plate hole wider than the plate fails, and a hole past half the plate width warns that a tie is needed. I-joists are not given the solid-sawn limits. Their holes belong to the manufacturer's chart.

`ExplainRequest` on each hit is the slot a later explainer could fill. Nothing in this build calls a model.

## Where the numbers come from

Checked 2026-12-06 unless noted.

| What | Source |
| --- | --- |
| Fitting center-to-end, socket depth, OD | Charlotte Pipe *Plastic Pipe and Fittings* DC-DWV609, updated April 7, 2026. https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf |
| Pipe OD | Same catalog, ASTM D2665 dimensions: 1-1/4 = 1.660, 1-1/2 = 1.900, 2 = 2.375, 3 = 3.500, 4 = 4.500 |
| Socket depth | Coupling part 100: (overall length − stop-to-stop gap) / 2 |
| Dressed lumber | Nominal 2x sizes used in the trade (1.5 × 3.5, 1.5 × 5.5, 1.5 × 7.25, 1.5 × 9.25, 1.5 × 11.25). The PS 20 PDF was not re-opened for this build. |
| Washington plumbing | 2021 UPC via WAC 51-56. Chapters 5, 12, and 14 are not adopted. The DFU, slope, fitting, and trap-arm sections used here were not amended in the WAC text that was checked. |
| UPC tables | Table 702.1 fixture units, Table 703.2 pipe capacity, Table 1002.2 trap arm, sections 706 and 905, section 708.1 slope. Read from public postings of the UPC, not copied here. |
| Joist and stud boring | IRC R502.8.1 and R602.6 / R602.6.1. Washington residential framing follows the IRC even though the plumbing is the UPC. |
| Prices | Home Depot search snippets for PVC fittings, dated 2026-12-06. Product pages were not confirmed. Every price is `unverified`. ABS was not priced. Pipe sticks are not priced. The subtotal is a PVC reference only. |

NIBCO and Mueller / Streamline dimension sheets were not retrieved. Where a Charlotte letter was ambiguous, the data file says so. The 3 inch cleanout's overall length was a messy extract and is not used for layout.

## Deferred

- Wet venting and circuit venting.
- Cleanout spacing (the amended cleanout rule was read and not encoded).
- An isometric or a printed cut sheet.
- Real fitting solids in the 3D view. Street fittings are in the library and are not auto-selected.
- I-joist manufacturer hole charts.
- Multi-story stacks, and a stack that is cut into pieces between fittings. The stack is one vertical pipe.
- Pipe nesting and a stick price.
- ABS prices, and any price that was not on a snippet.
- NIBCO and Mueller dimensions.
- Double sanitary tees. The sample uses two tees at different heights.
- The IRC drainage-fixture-unit tables. That profile still uses the UPC numbers and marks the hits unverified.
- A model that explains a failure in prose. The request object is the only hook.
- Notching, and the metal tie itself. The plate warning names the tie; it does not draw one.

## Tests

`npm test` covers socket depth, hole diameter, the 4 inch grid offset, joist and stud bore limits, route scoring (holes beat fittings and length), the UPC slope failure, the washer's 0.30 inch window, and the vent-over-drain clearance.

Screenshots of the sample (side view with the score panel, the view under the joists, and the hole schedule) are in `docs/screenshots/`.
