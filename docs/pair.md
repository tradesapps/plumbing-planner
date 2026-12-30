# Two walls, one main · #232

Open **[/pair.html](../pair.html)**. This synthetic site has two facing-away lavatory rough-ins, an open service space and a common 3″ main. It tests the coupling between two otherwise independent [wall](wall.md) assemblies. The single joist and the free space in the model describe a cropped trial. No site survey is inferred from a photo.

## When can I trust an empty result?

* **[Three exclusions and a fourth solution](../pair.html?case=scope)**. Press **Try bends on both sides**. The fourth arrangement works with the same pins and site. Each of the other patterns needs a straight branch, and neither held wye can accept one in the modeled range.
* **[Glued drop](../pair.html?case=glued)**. Try all three hole centers. A physical collision at a fixed pipe cannot be solved by working farther downstream. A small change in what you know about the hole can still change the answer.
* **[Held link](../pair.html?case=link)**. Derive wall slopes from the actual wye stations instead of relying on the menu of grades. **[Tape readings](../pair.html?case=tape)** shows why a rounded dimension can hide multiple alternatives. **[Swap bend sides](../pair.html?case=trade)** compares two verified options for working room.

Use **Examples** to open a comparison in its own tab. The original tab retains your pins. See [challenge inputs, misses and recovery counts](../findings/paired/README.md). All numerical results depend on nominal parts and the declared framing. There is no measured field success rate.

## Try this sequence

1. Start with **Fixed openings** and press **Inspect wyes**. The two red fittings overlap. The viewer draws both in their required positions and omits the impossible connector. **Evidence** shows why a finer grade search alone cannot fix the collision.
2. Before considering new holes, select **Two 45° bends**. Inspect A’s new path. Switch back to **Straight branch** to compare. Then choose **Keep A and try new B openings**. With B at 32″ there are three grade combinations with a positive gap, all very tight. Choose **Try both walls in new framing**. The largest nominal gap in this menu is just over 4″. Gold highlights the connector. Its cut includes an additional 3″ for the two sockets.
3. **Cut list → A · Floor drop → Pin** then **Options**. In the default new-framing solution, pinning this drop leaves eight choices. Pick a different cell or cycle grade pairs. Green marks the held pipe. Both ends are fixed. A dash means every listed choice there would move the pin. Choosing an incompatible trial leaves the plan unchanged.
4. **Export** saves the trial. **Open** checks all the endpoints, grades and pins against a rebuilt assembly. Pinning is available only on passing pairs. Release the held drop before returning to the original fixed holes.
5. Choose **Tight B openings** to inspect a clearance-only miss. The plate and deck clear the pipe, but the extra ⅛″ of required diameter cannot fit. The viewer leaves it flagged.

![Two wyes and their connector in a different framing trial](reach/pair.png)

## Keep the holes and change the branch

Open **[/pair.html?case=offset](../pair.html?case=offset)**. Select **Straight branch** and **Two 45° bends** to compare at the same chosen grades. The below-floor view hides the upper fittings in Cutaway. Full frame and Pipes only restore them. On the original X24 / X30 site, both wall grades at ⅜″/ft:

| Quantity | Direct | Offset A with a 2″ connector |
|---|---:|---:|
| Wye spacing along the main | 5.997″ | 10.993″ |
| Exposed main link | 2.003″ overlap | 2.993″ clear |
| Cuts that constitute a complete route | None | 17 |
| Added 2″ PVC 321 bends | 0 | 2 |
| New openings | 0 | 0 |

![Offset A below the floor with a clear link](reach/offset.png)

The upstream stop, direction and vent stay fixed on each wall. A's drop keeps its axis and top stop, but its low cut changes. The entire B fixture branch stays put. A pin on B’s drop allows comparison. A pin on the new connector does not allow removing it. Exporting an overlap records the trial without a false cut list.

Two parallel outside legs on A use the original diagonal unit vector v. Between them a short pipe points along w. Its grade is ⅜″/ft. The equations |w| = 1 and v·w = cos(45°) leave a choice of headings. This trial takes the heading across the service space. The 2″ PVC 321 hub elbows have 1½″ center-to-stop and ¾″ insertion per the [Charlotte DC-DWV catalog](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf) pp. 32 and 10. Hence a 2″ connector means 5″ center separation and ½″ exposed. The chosen connector and reach in Z determine the total outer length. A linear intersection with the main determines the sweep elevation. Split the remaining outside length to equalize exposed gaps.

For the three connector cuts (1¾″, 2″ and 2½″), 27 of 48 grade and cut combinations pass. These are nominal geometric witnesses. The step adds no joint play and changes no hole, but introduces two new molded fittings. The model checks their swept shapes against the deck and other parts with separating planes, excluding deliberate socket engagement. The connector grade is fixed and the bodies are still approximations. This route requires separate consideration of fitting tolerances, access, venting and installation order. It directly challenges any whole-site conclusion drawn from the straight pattern alone.

## What was tested

Coordinates in inches, Y up. A has an arm stop at (10,24,14) and a vent endpoint at (16,72,14). B has (16,24,46) and (22,72,46). The stubs face outwards. Each wall has two studs and a plate. The two subfloor panels meet at Z30. Both use the [same graded main, joist and nominal PVC data](wall.md). Only the cutaway crops timber. A new opening trial uses new stock with no prior penetrations. There is no change to the joist.

| Trial | A centers | B centers | Passing pairs | Allowance only |
|---|---|---|---:|---:|
| Fixed Ø2⅝″ | 24 | 30 | 0 / 16 | 0 |
| Keep A | 24 | 26, 28, 30, 32 | 3 / 64 | 0 |
| New framing | 20, 22, 24, 26 | 26, 28, 30, 32 | 36 / 256 | 0 |
| B at Ø2½″ | 20, 22, 24, 26 | 30 | 0 / 64 | 12 |

These straight-branch counts use four centered grades on each wall. The menu sorts passing combinations by exposed connector length. The separate cut replay reconstructs the two wye centers from branch ends, verifies three directed main segments, tests both fixture paths, the openings, and any held ends. The viewer also checks spacing among straight cuts, the wall fittings against timber, and separation across the two sets of fitted parts. Unresolved profile bounds do not prove a collision. Actual outer shapes, ability to assemble, grade margins, dry vent use and framing remain open.

## Why the fixed openings fail for this particular assembly

The first wye consumes ⅞″ + 1½″ downstream and the next consumes 4⅛″ + 1½″ upstream. That requires 8″ along the main. Each wall alone admits three grades, but none of the nine combinations has this room.

For a continuous check let X be the drop center at Y 0.375″. The plate alone confines X to ±0.125″ of its bore center even if we waive all extra clearance. Let g be wall fall per inch from 1/48 to 1/24. A 90° sweep and straight branch to the 45° wye require the following wye station W in the X direction.

```text
u = 16 sqrt(2305 / (2303 + 192g − 2303g²))
W = (X − 5.375g + u(1 + g²)) / (1 + g/48)
```

Bounding the denominator inside the square root between 2302 and 2311 gives 15.9 < u < 16.1. Over X from 19 to 33, substitution gives 15.6 < W − X < 16.1. The two wyes can therefore be at most (6 + 0.25 + 0.5) × √2305/48 = 6.751465″ apart along the main. This necessary condition excludes that connection pattern. Adding more elbows changes the equation and requires a separate test.

Run `npx vitest run tests/paired tests/study tests/wall.test.ts`. Neither the finite counts nor this continuous bound applies to all possible ways of plumbing the room.

## Ask without a fitting hint

Start with **Fixed openings** and select **Show this route**. The app checks the unchanged site across both patterns before suggesting new holes. Pins are part of the query. Pattern buttons preserve both current grades. The suggestion button can also change grades, as printed on the button panel. A green selection is still a nominal model result.

For other sites run `npx vite-node scripts/pair.ts site.json`. The file describes the two pairs of coaxial openings in inches. Omit the file for the example site. The optional budget limits assembly probes. Each X lies in 20–26 (A) or 26–32 (B). The allowed opening diameter is 2.375–2.75. Use six decimal places or fewer. Other fixture, framing and main dimensions remain fixed.

```json
{"site":{"A":{"x":24,"diameter":2.625},"B":{"x":30,"diameter":2.625}},"budget":100}
```

The query checks the simple connection and three offset cuts in turn for each grade pair. Where the regular four grades miss the entire opening interval, it also asks for its midpoint. There are 64 probes on the original site. The first 21 miss and probe 22 fits. Ranking considers inspection gaps under ⅛″, number of bends, spare opening allowance, hardware and socket room, branch grade and link room, in order. **menu-miss** leaves other fittings, off-center drops, continuous cut lengths and grades unresolved. The straight-pattern exclusion is reported separately. The output includes the first candidate's cut ends and independent replay. Only the original site receives a viewer record, matching the set of explicitly supported sites. The same command accepts a saved viewer record to check the chosen geometry and pins.

## Compare a mathematical cut with a field mark

Open **[/pair.html?case=challenge](../pair.html?case=challenge)** or **Test site** in the main view. The latter starts at the current plan's openings and holds its pinned cuts. Testing a different site leaves the underlying plan intact. **Back to plan** restores it. **Export** writes a separate `reach-site-1` file. **Open** repeats the search and checks the saved selection and all ends. The CLI also accepts this file. It recalculates diagnostics, ignoring any saved margins.

On **Almost touching**, try the following in order.

| Control | Result | What it means |
|---|---|---|
| Presets | 0 / 64 | The preset cuts miss. Other lengths remain open. |
| Free cut, limit 64 | Incomplete | No length probe has run. |
| Free cut, limit 100 | 2 / 66 | At ½ and ⅜ inch per foot the connector window is 3.188344–3.194042″. The best cut there leaves 0.00236″. |
| 1/16″ cut | 1 / 65 | 3 3/16″ fits after a grade change, leaving one branch at the minimum fall. Only this connector is quantized. |
| ±1/32″ center error | Clearance could fall short | The nominal pipe stays fixed. A hole can move along X in the adverse direction. This changes the clearance estimate without re-solving. |

Free cut and 1/16″ cut use the preset menu first, then additional probes if the menu finds no passing assembly. The green strip describes socket spacing for the two selected grades. Changing a cut or a grade still requires full replay. **Allowance short** allows inspection of a route with a clearance shortfall. **Wood interference** has a physical obstruction for these patterns. The desired extra diameter is ⅛″. Neither case changes the holes.

The [challenge results](../findings/paired/README.md) show why a nominal fit and a reliable installation are different questions. All examples use synthetic opening data. Actual coring position, molding, socket engagement, direction at terminals, ability to install, protection and code remain separate checks.

![Connector window and bore measurement sensitivity](reach/pair-test.jpg)

## What changes when the source changes?

In **Cut list**, pin the link on a passing offset pair and expand **Catalog vs. Revit**. Tap a row to locate the nominal pipe. **Test site** includes the same comparison on returned routes. The geometry and pins stay put. Each row reports how far the two pipe stops would move along the pipe, measured from start toward end. New length minus old length equals end motion minus start motion.

![Same-length link with two changed ends](reach/pair-bim.jpg)

The manufacturer is Charlotte Pipe and Foundry. The object creators in the files differ. These are lookup rows from the manufacturer’s product library. Accessed 2026-12-30 UTC. Use the size key in the [extracted record](../src/paired/bim.json), since the family's saved description can refer to a different size. The [printed PVC drawing](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf), DC-DWV April 2026, stays the control.

| PVC part and nominal size | Revit object creator | Catalog, inches | Revit table, inches |
|---|---|---|---|
| [300 · 2](https://charlottepipe.archbase.io/products/6d033ad9-1df1-49f2-852c-1fda18186356) | Reed Construction Data | A 2.3125, socket .75 | A 2.3125, Hub Length 1.375 |
| [304 · 2](https://charlottepipe.archbase.io/products/43fa57c8-8422-4f75-b956-243987de765f) | SMARTBIM, LLC | A 3.25 | A 3.25 |
| [321 · 2](https://charlottepipe.archbase.io/products/f70d0583-5c29-4291-9dfd-80b8fa9d3927) | Reed Construction Data | A 1.5 | A 1.5 |
| [401 · 2 × 2 × 1½](https://charlottepipe.archbase.io/products/0c26fc2d-6cc5-4f3a-8702-7eb6c4f03d8f) | SMARTBIM, LLC | A 2.1875, B 3.03125, C 1.9375 | A 2.2, B 3.125, C 1.888889 |
| [601 · 3 × 3 × 2](https://charlottepipe.archbase.io/products/083cd9c5-01e3-403d-8040-10de12fa09ff) | SMARTBIM, LLC | A 5, B .875, C 4.625 | A 5, B .88, C 4.333333 |

**Conditional comparison.** Keep fitting intersections and axes fixed and suppose A, B and C refer to the same points as the printed drawings. For 401 the three offsets are B − C, C and A. For 601 they are A − B, B and C. On the 17-cut assembly this changes the length of 10 pipes. The link is an eleventh affected pipe. Its two stops both move .005″ downstream since the 601 A dimension remains 5″. A length-only pin would miss that translation. The wye branch would need .291667″ more pipe. Neither source has been independently measured on molded fittings.

The 300 field called Hub Length has an ambiguous reference. The comparison retains p.10 socket depths. The export's separate stressGap field shows the exposed length **if** the 300 field replaced the .75″ socket depth, an extra .625″ per end at a 300. Neither scenario modifies actual pins or models deflection, seat force, pitch, the Revit solid or its mating connectors. Equality of a lookup value alone cannot verify those properties.

Download each Revit ZIP from the five linked product pages as 300.zip through 601.zip by part number. In an environment with Python 3 and olefile 0.47 run

```sh
python3 scripts/read-paired-bim.py /path/to/zips | diff -u src/paired/bim.json -
```

The extractor checks each RFA revision, family name, units header, row label, nominal diameters and next key. Different file versions require checking the lookup in Revit. No manufacturer files are bundled.

## Move the pipe inside the hole

Open **[/pair.html?case=inside](../pair.html?case=inside)**. A and B have Ø2¾″ openings at X25 and X26.71875. Click **Free cut** for the centered control, then **Use room** to consider off-center drops. The two tracks show where each pipe axis can cross the middle of the combined plate and deck at Y ⅜″. The dashed mark is the actual bore center. The white dot is the pipe. Green retains the requested ⅛″ of extra opening diameter. Amber clears the wood but loses some of that allowance. The selected route can be located on either wall. Verify fit at both outer faces before judging from the picture.

Try **Drop A → Pin & solve** and change only B's measured center to 26.725. The solver keeps both ends of A's drop. Check another route with the arrows. Each fit retains those same ends. **Pin a pipe and solve the rest** also allows inspection and holding from the cut list. Pins in Test site affect that trial only. Export the site to keep them. **Back to plan** restores the earlier plan.

![A pinned drop and three remaining routes](reach/slide.jpg)

A simple check at the original two openings holds the grades at ½ and ⅜ inch per foot and the offset cut at 3 3/16″. Centering gives a 0.04432″ overlap at the wyes. Moving A left and B right by 1/32″ each gives 0.01815″ of space. This is a geometric witness with only 0.004625″ of exposed pipe elsewhere. The search also adjusts cut length and positions, so its first result leaves more room. **Clear wood only** shows how an allowance miss looks. The site is synthetic. No drilling authorization, molded fitting verification or joint play is implied.

For the CLI use `"policy":"slide"`. The solver runs the centered control first, then tries lateral room at four grades per wall for the two-bend offset. It tests clearance-only positions separately after strict search misses. With pins, both XYZ coordinates at both ends constrain a small linear program for each grade pair. The budget counts candidate probes, excluding the computations used to generate them. Pins are checked again during replay with a numerical tolerance of 10⁻⁹″. A failed search still leaves untested settings.

## Which negative results can we defend?

Open **[/pair.html?case=proof](../pair.html?case=proof)**. All three examples below fix A at X25, both opening diameters at 2¾″ and the measured main. Switch the dropdown to compare. The chart gives upper bounds rounded **up**, even if that last digit makes a narrow case look unresolved.

| Example | B center | Additional condition | Direct, at most | Two bends on A, at most |
|---|---:|---|---:|---:|
| Room in the holes | 26.71875 | Centered with reserve | 1.784″ | 7.975″ |
| Clear wood only | 26.5625 | Anywhere retaining reserve | 1.796″ | 7.988″ |
| Close wyes | 26.375 | Anywhere clearing physical OD | 1.734″ | 7.925″ |

Two 601 wyes with their angled branches entering at 45° need at least 8″ of separation along the main. The first row rules out only centered placements. The second excludes even off-center placements at full allowance. In both rows the viewer has an actual route under the next weaker condition. In the third, neither pattern can work even at zero extra allowance. All three claims assume the catalog stop and socket dimensions. These conclusions say nothing about additional bends, other connector pitches, a different main, other fittings or alternate wall planes.

### Coverage argument

Take both wall grades independently over [¼, ½] inches per foot. Partition each axis into contiguous closed bands. All quantities below are intervals over a whole band including its ends. Distance is in inches. For wall grade G put g = G / 12. The direct outer branch has unit components (v, −gv, ±z), where v = √(2305/2)/(48+g) and z = √(1−v²(1+g²)). If even the upper end of gv√2305 is less than 1, branch fall is too low. Otherwise the lateral range at Y = ⅜ lies within X ± R, with R = (bore diameter − D√(1+g²))/2 − 1.125g. D is 2.5 with allowance, 2.375 without. Reject a band only when even the upper bound R is negative. Set the permitted displacement to zero for the centered control.

Given actual drop station x and K = 1+g², the main intersection expressed as distance along the main from its start is

```text
W = (√2305 / 48) (x + K·16·v/z − 5.375g − M·gain) / (1 + g/48)
gain = K·(v/z)·wz − wx − g·h
```

For direct connections M = 0. For the A-side offset, (wx, −h, wz) is the unit direction across the bay with h = 1/√1025. The two outer legs are parallel. The middle leg forms 45° with each, following the across-bay root. Their total outer length must accommodate at least 13.875″ of fittings and sockets. Thus the middle leg's center distance M lies in [4.5, (16 − 13.875z)/wz], regardless of how the spare length is divided between the outer legs. The first limit is two 1.5″ takeoffs and two ¾″ sockets. Considering all such lengths enlarges the set over what the search may actually use.

The checker uses integer intervals scaled by 10¹² and outward rounding on products, quotients and square roots. It takes the union hull of station bounds on each wall before testing both wye orders. Upper separation is max(A high − B low, B high − A low). Ignoring pins, access, other clashes and body constraints can only broaden this bound. An upper bound below 8 excludes the pattern. An upper bound of 8 or more establishes nothing. Exclusions do not depend on a successful candidate search.

### Independent checks

The browser and CLI recompute the coverage record on opening an exported test. To audit the three cases by a separate calculation, install mpmath 1.3.0 and run `python3 scripts/paired_spacing_audit.py 128`. This version uses interval bearings and spherical angles in Python instead of projecting Cartesian unit vectors in TypeScript. It bounds the two-bend paths respectively by 7.972372″, 7.984645″ and 7.922235″ at 128 bands. Bounds can differ with band count.

Run `npx vite-node scripts/check-paired-spacing.ts` to test the envelope against independently constructed positive or wood-clear routes. The 224 fixtures provide 532 applicable comparisons, since each witness can satisfy several nested conditions. The method is specific to the two declared shapes.

![Scoped spacing exclusion on the third site](reach/pair-bound.jpg)

## A third arrangement on exactly the same site

Open **[/pair.html?case=proof](../pair.html?case=proof)** and press **Try bends on B**. Or go directly to **[/pair.html?case=opposite](../pair.html?case=opposite)**. The earlier exclusions still stand. Their scope covers straight branches and a pair of elbows on A. With the pair on B instead, the second wye moves 7.0008″ downstream and both drops can stay centered. No change to the openings, fixture points, main or requested clearances.

![Same four openings and the bends on B](reach/pair-b.jpg)

| Quantity | Both arms ⅜″ per foot |
|---|---:|
| B connector cut | 4″ |
| Wye separation | 8.375162″ |
| Exposed space between wyes | 0.375162″ |
| Exposed outlet to end of main | 0.437260″ |
| Fall on parallel branch legs per foot | 0.265115″ |
| Spare radial clearance at the drops with allowance | 0.089234″ |

In the W formula above for B, the outer leg's Z component changes sign. The new heading of the middle leg rotates by the positive cone angle from that signed bearing. Each inch of connector adds roughly an inch to the link and consumes the same length at the far outlet. The allowable interval under socket constraints at this grade is 3.624879″ to 4.437213″ (lower end rounded up, upper end down). There are 13 sixteenth-inch marks in it. The app balances the exposed pipe between elbows, downstream outlet and link, preferring a mark when one exists. It replays the selected length for each grade pair. The other marks are **not** certified routes. Probe count excludes the calculations used to generate the length.

Use the CLI with policy `opposite` or a saved trial. Run `python3 scripts/pair_reference.py --export file.json` on the exported test to reconstruct its cut ends independently. This script validates geometry, branch fall, and drop clearance. It does not independently measure molded shapes or validate fitting use. Grade sampling, limited branch shapes and free terminal directions still matter. A clearance flag in another pattern can disappear here without relaxing the target.

## Does a straight vent actually connect?

Open **[/pair.html?case=vents](../pair.html?case=vents)**. This keeps the previous hole centers and adds two synthetic direction measurements. The top cut is at Y = 72″. The dashed amber line drops plumb from this point. The solid line follows the pipe axis down to the lower cut center. View either vent, orbit the wall or press **Wyes** to inspect the same route downstairs.

![One vent and the plumb reference in the wall](reach/pair-vents.jpg)

- **Free both** lets each solution choose its approach to the top point. With a wall grade of ⅜″ per foot, the pipe leans 1.789911° from plumb. A plumb line from the same top point misses the lower cut center by 1.436064″.
- **Plumb A** fixes A to 0″ horizontal travel per 12″ rise. The rigid 90° tee in this family cannot accommodate that direction and the required arm fall simultaneously. Choosing another downstream arrangement cannot help.
- **0.39 / 0.42** fixes two non-preset leans. Search solves those grades directly. With the bends on B the returned offset cut is 4 1/16″. Both openings and top points stay fixed.
- Enter independent values in the wall plane, up to six decimal places. Leave an axis blank for a point-only connection. The two fixture stubs retain their nominal ¼″ per foot fall and their yaw is reported separately. Their free ends are outside the site constraints.

For a single straight vent from a square tee, the arm vector (1, −G/12, 0) must be perpendicular to the vent vector (L/12, 1, 0). Therefore the prescribed lean L **fixes** G. In the branch family here the requirement of ¼″/ft on each outer diagonal additionally implies (2305G)² ≥ 2(576+G)². The minimum wall grade is approximately 0.353616964″/ft. Between ¼ and that value the arm passes while the diagonal fails. The signed grade, squared inequality and centered bore diameter bound are tested with integer arithmetic. These exclusions apply to a straight vent, nominal tee, sweep and branch geometry only. Fitting pitch, a separate vent offset or an out-of-plane connection would require another model.

Direction-constrained exports use reach-site-2 to prevent older clients silently dropping the axes. In the CLI pass a vents object inside site, such as `"vents":{"A":0.39,"B":0.42}`. Both fields are required, with null meaning free. Reopening reconstructs the route and compares the actual vent cut ends with each prescribed direction. Changing an opening retains vent constraints. The separate two-pattern spacing table ignores vent directions and pins so it stays a conservative upper bound.

## What the last socket changes

Go to **[/pair.html?case=outlet](../pair.html?case=outlet)**. Try **Bends on B** to keep both drop axes centered, then **Try all three** to search direct branches and bends on either side while using lateral room. Choose any of the three **Short main** sites to compare. They differ only in A’s bore location. Keep both example vent axes fixed at 0.45 and 0.44″/ft.

| A center | Result | Limiting measurement |
|---|---|---|
| 25⅞″ | Very tight nominal fit | A moves left 0.047744″ within the opening. Exposed link and outlet each measure 0.009190″. |
| 25 15/16″ | Clears wood with an exception | This witness needs 0.106678″ more opening diameter on A to keep the extra ⅛″. The minimum shortfall on the main at full allowance is 0.034899″. |
| 26″ | All three patterns excluded | Even using all available room, B’s path is at least 0.034855″ short. Both other patterns fail the wye spacing test. |

![Very short socket gap at the finite main outlet](reach/pair-outlet.jpg)

The combined solver tries an interior placement for each pattern and grade pair. At fixed grades, translating either drop and changing the connector length moves every rigid cut end affinely within the chosen wye order. A small linear program maximizes a common lower bound on bore clearance and available length around the bends, link and outlet. Both ends of every held pipe are equality constraints. When the clearance score ties, less lateral motion wins. Rebuild each candidate, check the full assembly and replay the endpoints. If no standard fit appears, try the physical pipe OD separately, without modifying the original measurements. This is a candidate generator. A clearance-exception witness reports the deficit for that placement, not the smallest possible deficit.

**Exclusion check.** At the two prescribed vent leans, the A and B grades are fixed. Use interval arithmetic to bound A’s direct station in the main, at all permitted lateral positions. For the B-side offset, verify that the station gain per inch of connector is positive. Even at minimum connector length and with the most favorable allowed drop positions the B wye must still be downstream of A. If the order cannot be established this check is unavailable. The remaining length after A must be at least 8 + 0.875 + 1.5 = 10.375″. This follows from spacing the two 601s, reaching the downstream stop and providing the outlet socket depth. No adjustment to the B connector can change how much main is left after A. Exclude all three patterns only if the separate direct and A-side checks also exclude their paths. Other shapes, components and orientations remain open.

See the [128-case reference](../findings/paired/README.md#outlet-challenge--fixed-in-plane-vent-directions) for a CLI check. The **combined** policy counts assembled candidate probes after computing the placement proposals. Exhausting this budget does not demonstrate a physical obstruction.

## A glued connector can tell us the wall grade

Open **[/pair.html?case=held](../pair.html?case=held)**. The starting input contains the two ends and size of B’s 4 1/16″ connector from the earlier vent study. Both vent directions are now free. Select **Check both ends**, then cycle through the results. B’s arm grade stays at 0.42″ per foot while A changes. The held connector remains green and its coordinates stay within 10⁻⁹″ of the original cut. The tolerance is for numerical replay. Physical joint play is zero in the model.

![One green pipe held while the other wall changes](reach/pair-held.jpg)

The original search only used a held pipe to reject routes. If the position required a different grade from every sampled grade, it could never propose the right placement. **Try all three** also reads the pipe direction. An arm, vent, drop, stub or branch determines its wall grade through the known orthogonal connections. An offset connector is harder. Let m be the direction of the main, w the direction of the held connector and v the unknown parallel branch direction. Both 45° fittings require v·m = v·w = √½. The point closest to the origin on the intersection of these two planes is √½ (m+w)/(1+m·w). Add or subtract a multiple of the unit normal to both to obtain the possible unit vectors. Try each consistent with the side of the wall and the grade limits. Reconstruct every cut and check the original endpoints again.

A main inlet, link or outlet constrains wye stations instead. Its direction alone cannot reveal a unique wall grade. Recorded coordinates retain full precision even when a displayed dimension is rounded. A tape reading is a different input from two exact modeled ends.

## Which option leaves room?

Open **[/pair.html?case=space](../pair.html?case=space)**. Compare the cuts using **Show original cuts** and **Balance socket gaps**. A connector cut of about 3.155″ leaves only 0.02673″ exposed somewhere in the route. Shorten that connector to about 2.201″ and the smallest visible run increases to 0.70086″. This changes the adjacent cuts and wye position. The drop axes, wall grades, fittings and held cuts stay fixed.

![Two wall sections and a comparison of the smallest exposed lengths](reach/pair-space.jpg)

The solver checks the length that maximizes the smallest modeled free section in the connector window. Each additional check consumes a probe. It keeps the original if a pin would move, a physical check fails, the bore or body gap gets worse, the exposed length does not improve or the budget runs out. This does not guarantee a particular installation sequence, clearance to rotate a fitting, or room for a tool.

Try **[/pair.html?case=trade](../pair.html?case=trade)**. The first option has less than 1/16″ of exposed pipe. **See roomier option** shows another already verified choice. In this case the bends move to A and both wall grades change. **Return to first choice** reverses the comparison. The shortcut looks for a nominal fit with both body separation and exposed pipe at least ⅛″ and no reduction in either or the minimum bore allowance. The two fractions are display thresholds. They have no code or manufacturer authority.

## When a tape reading changes the answer

Try **[/pair.html?case=tape](../pair.html?case=tape)**. Start with **Exact**, then compare **Low**, **Middle** and **High**. These are hypotheses about the same arm. The chart shows the range of slopes allowed by the readings and the spare radius in the centered plate and subfloor holes on wall A. Teal meets the extra clearance, gold clears wood only and red intersects wood. This range only describes that bore question. The rest of the assembly is rebuilt and checked at the selected slope.

![Run and fall readings on a two-wall cutaway](reach/pair-tape.jpg)

The start of the arm at (10, 24, 14), the vent endpoint and the fitting stops are assumed exact. Run and vertical drop to the pipe end inside the tee are rounded separately to the nearest mark. Hidden insertion depths would have to be established to infer these from exposed pipe. The modeled dimensions are a controlled experiment. The precision of the numbers below is computational.

| Reading 3¼″ across, ⅛″ down to nearest 1/16″ | Grade in inches per foot | A spare radius, inches |
|---|---:|---:|
| Both treated as exact | ratio 0.461538 | No matching tee stop |
| Low end | 0.405159 | +0.000804 |
| Midpoint | 0.412938 | +0.000047 |
| High end | 0.420718 | −0.000710 |

The high case still has 0.061828″ between pipe and wood. No pivot or joint flexibility has been added. The small differences mean that the assumed hole size and stop dimensions also need verification. A displayed fit here is too sensitive to use as a cutting instruction.

For slope g in inches per inch the horizontal run is (6 − 48g)/(1 + g²) − (35/32)/√(1 + g²), from projecting the vent point onto the arm and subtracting the tee stop. Vertical drop is g times the run. Run decreases and drop increases over the allowed interval. Bisect each reading at both rounding edges and intersect the grade intervals, including ties. The radial spare at the centered holes decreases with grade as D/2 − 1.25√(1 + g²) − 1.125g. The physical limit substitutes the pipe radius 1.1875″ for 1.25″. These are floating point diagnostics.

Pinning a verified arm locks both modeled endpoints at full precision. Clicking another interpretation cannot move it. Releasing the pin makes the selected interpretation active again. An exact vent lean can also determine the grade. A tape study is saved separately as reach-site-3 with the readings and the scenario. Older site exports still replay without a tape assumption.

## The fixed link test

Open **[/pair.html?case=link](../pair.html?case=link)** and choose **Solve from both wyes**. Compare the result with **Compare sampled grades**. Both tests keep the same openings, 3″ link endpoints and nominal fitting stops. In this synthetic test the green link is already in place.

* With sampled wall slopes, the first suggestion falls short by about 0.01726″ of opening diameter. That would be a poor reason to enlarge a hole.
* Accounting for the two wye positions gives a nominal fit. Its slopes are about 0.467727 and 0.395125″ per foot, with about 0.001″ spare radius. Field precision is an open question.
* In **[/pair.html?case=edge](../pair.html?case=edge)**, the same pin is used with much smaller holes. Sampled grades show nothing. Solving from the two wyes recovers a wood-clear alternative with insufficient allowance. The solver never changes a hole to promote the result.

![Both wyes and their fixed green link in the viewer](reach/pair-link.jpg)

For the modeled A-before-B order, take the X positions of the two main wyes from the held link. Subtract (7/8)(48/√2305) from the upstream pipe end. Add (33/8)(48/√2305) to the downstream end. For a straight branch the required drop position X at the common midplane follows from the wye projection W and slope g in inches per inch.

```
u = 16 √(2305 / (2303 + 192g − 2303g²))
X = W(1 + g/48) + 5.375g − (1 + g²)u
```

The denominator under the radical is increasing up to g = 1/24. Over the permitted range, u decreases and is less than 16.1. Thus dX/dg is greater than 5.375 − 2(1/24)16.1 for nonnegative W. Bisect to propose the grade that centers the straight drop at the measured hole. A prescribed vent direction or a held branch still has priority. Try these grades alongside the original samples, including on layouts with a bend pair on the other side. Only actual assemblies matching both held endpoints and independent replay can be displayed.

This inverse supplies candidates. It cannot exclude every bend arrangement, alternate takeoff, reversed wye order or non-centered solution. Example measurements are synthetic and deliberately close to a limit. These tiny positive clearances are not a recommendation to drill.

## Try this first · a valid exclusion and a working route

[Show the exclusion](../pair.html?case=scope). The green line in the diagram represents the fixed 3″ link and its two wye stations. Each gold bar bounds every station that wall could reach with a direct branch, even if the installer had the full bore to work with. Neither end lands in either bar. **At least one branch must be direct in each of the first three layouts**, so all three fail, regardless of which wye comes first. Select **Try bends on both sides**.

![Outer bounds for the three earlier layouts](reach/pair-scope.jpg)

[Show the fourth layout](../pair.html?case=four). Each wall gets two 45° fittings. Both drops are centered. The solver determines each connector cut from a pair of station calculations one inch apart. That is enough because, with grade and drop fixed, moving the two elbows changes the wye station linearly. The fourth search tries only A upstream. Free drops are centered. A held drop uses its actual pipe line. The endpoints, fall, sockets, holes, fitting envelopes, neighboring branch and held pipe have to pass again.

![Recovered fourth layout on both sides of the held pipe](reach/pair-four.jpg)

| Dimension | Before and after |
|---|---|
| Holes | X 24″ and 26.375″, both Ø2.625″ |
| Fixed vent X travel per foot up | 0.39″ and 0.42″ |
| Held wye centers X | 34.56453″ and 48.79393″ |
| Outer bounds for direct A | 39.684291–39.918168″ |
| Outer bounds for direct B | 42.057231–42.291719″ |

The recovered connector cuts are 2¼″ and 3⅝″ including insertion. The assembly has 19 cuts. The least exposed length is 0.66623″, modeled body separation 0.37293″ and smallest radial spare 0.02236″. No hole, pin, pitch or fit allowance was changed to recover the assembly.

**How the scope is checked.** The enclosure uses the same outward interval arithmetic as the spacing study. Cover the continuous ¼–½″ per foot grade domain in 64 bands. Drop only bands that cannot possibly satisfy branch fall or pass the bore. Expand each center by the upper bound on possible axial movement inside the bore. Bound each direct wye independently, ignoring vent and other positional restrictions. Compute both fixed wye positions from the link endpoints and the asymmetric catalog stops. Round every bound outward. Only exclude the three arrangements if each wye is outside the entire enclosure for both walls. Overlap is inconclusive.

The fourth result assumes the catalog dimensions and fitting envelope model. Confirm real connector directions, dry access, the actual vent system, both fittings’ reference dimensions, hole locations and structural limits. The example does not prove installation or compliance.

## One held drop, three hole centers

[Keep B and the link](../pair.html?case=glued). The green 2″ floor drop is already fixed. The green 3″ link fixes both wye stations. The buttons represent different measurements of a pair of aligned Ø2⅝″ holes in the plate and deck. Each change is explicit. All endpoints of the two pinned pipes stay fixed. No joint play or automatic drilling is allowed.

| Common bore center to the right of B | Pipe to wood | Spare after extra ⅛″ of diameter | Result at the entered dimensions |
|---|---:|---:|---|
| 1/64″ | +0.06927″ | +0.00673″ | Meets the allowance |
| 1/32″ | +0.05365″ | −0.00889″ | Clears wood, allowance short |
| 3/32″ | −0.00885″ | −0.07139″ | Enters wood at the underside of the deck |

![Allowance short with the same held floor drop](reach/pair-glued.jpg)

The steel-blue marker shows pipe position halfway through the combined thickness. The colored bands include its lean and outside radius. A negative spare in the middle row is an exception to the requested opening allowance only. It gives no permission to modify framing or waive required fall, venting or other rules.

![A small modeled overlap and why the reading matters](reach/pair-contact.jpg)

**Test the measurement.** Try 3/32″, then change **Center error** between **None** and **±1/32″**. With zero error the held pipe occupies wood. With uncertainty in the common center along X, the worst position overlaps by 0.04010″ and the best clears by 0.02240″. The nominal collision and the pins stay in the file in both cases. The enlarged diagram uses different horizontal and vertical scales to show the edge.

The solver intersects the held cut with Y = 0.375″, midway between the top of the plate and the underside of the deck. Let the signed offset from the bore center there be d and the pipe's change in X per inch up be g. The smallest signed gap is the bore radius minus 1.1875√(1+g²) minus 1.125|g| minus |d|. Substitute 1.25 for 1.1875 for the enlarged diameter. For a center error e use |d|+e at worst and max(0, |d|−e) at best. The check assumes coaxial cylindrical holes and a rigid pipe in the wall plane. It covers one axis of measurement error. Actual holes, OD, pitch, endpoint depth and positions in other axes need their own evidence.

## Verify both examples in the built viewer

After `npm run build`, run `npm run preview -- --port 4173` and use the actual preview origin. With Python Playwright and Chromium available, run the following in a second terminal.

```sh
python3 -B scripts/paired_viewer_check.py http://localhost:4173
```

This covers desktop and emulated phone controls, save and replay, opening the second example without losing the first, all three contact states and changing measurement error while keeping every pin. The [reference suite](../findings/paired/README.md#contact-controls-with-known-obstructions) checks the numerical classifications independently.
