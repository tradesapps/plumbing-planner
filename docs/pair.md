# Two walls, one main · #232

Open **[/pair.html](../pair.html)**. This synthetic site has two facing-away lavatory rough-ins, an open service space and a common 3″ main. It tests the coupling between two otherwise independent [wall](wall.md) assemblies. The single joist and the free space in the model describe a cropped trial. No site survey is inferred from a photo.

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
