# The same five-inch space with street elbows

Open `/landing.html?case=street`. Compare **ABS catalog** and **Revit table**. Keep the 5″ terminal, choose **Turn left first**, then set the shorter spacing to 5″. The catalog leaves the first hub slightly inside the deck. Turning right clears it by less than 0.001″. Open **Check the depth limit** to distinguish a failed construction from an excluded family. Set the terminal to 5⅛″ to make the two sources agree on a nominal fit. Both still need real installation checks.

![Six turns from the same plumb drop](street.jpg)

The [original negative](triple.md) depends on which joints the search allows. Keep the wall, plumb pipe at X = 36, hole, ¾″ deck, lower tee stop at Y = 3.9375, receiving point (36.375, −5, 32), downstream direction (0, −1, 48) normalized, and at least ¼″ of fall per horizontal foot. No play or slip. The three hub × hub parts alone require at least 5.2577″. Allowing a spigot directly into a hub changes that answer. Under the current printed dimensions, two opposite layouts reach the same end. Neither has even 1/128″ of deck reserve at the default setting.

## Published dimensions

[Charlotte Pipe DC-DWV, April 2026, pp. 31–33](https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf#page=31) and the manufacturer's Revit library. Use the 2″ ABS row. A is the distance from the extended axes' intersection to the hub stop. For street fittings the drawing shows B to the spigot tip. Seat each joint fully. Keep ¾″ from stop to hub face in both models.

| Part | Bend | Printed A | Printed B | Family A | Family B |
|---|---|---:|---:|---:|---:|
| [319](https://charlottepipe.archbase.io/products/493f9c11-f76e-468a-b2bd-ecb1bc0e133f) | 60° | 1¼ | — | 1.31 | — |
| [320](https://charlottepipe.archbase.io/products/039f6784-f7f4-41fc-97f2-ace78ad685b8) | 60° street | 1 5/16 | 2 3/16 | 1.31 | 2.19 |
| [321](reach/bim.md) | 45° | 1½ | — | 1.50 | — |
| [323](https://charlottepipe.archbase.io/products/57c36662-5e99-44a2-ad7f-c915857fd885) | 45° street | 1 15/32 | 2⅛ | 1.50 | 2.38 |
| [324](https://charlottepipe.archbase.io/products/c6f9a127-e41f-4182-9442-e8f3f6a012c5) | 22½° | ½ | — | 0.69 | — |
| [326](https://charlottepipe.archbase.io/products/cfe460d0-1beb-4817-ba08-f92ba06fd028) | 22½° street | 11/16 | 1½ | 0.69 | 1.50 |

Families credit SMARTBIM, LLC, manufacturer Charlotte Pipe and Foundry, updated August 2019. [Pinned hashes, authors and 2″ rows](../src/triple/bim.json). Download the five Revit archives other than 321, name them by part number (e.g. `319.zip`), and use `python3 scripts/read-stack-bim.py DIRECTORY --street` with olefile installed. The 321 row is from the earlier [two-part comparison](reach/bim.md). The 319 Revit A resembles the 2″ PVC value after rounding. That coincidence cannot establish why they differ. We substitute A and B as a dimensional sensitivity check. The meaning of POD and PID varies across these rows and we keep the pipe and model shell radii unchanged. No regenerated solids, molded dimensions or friction fits are asserted.

## What a negative covers

Extend the [depth bound](triple.md#would-adding-more-elbows-work-at-5) to these six families. An inlet must be a hub to accept the plumb pipe. Permit both orientations of street fittings as a geometric relaxation. Two hubs require A₁ + A₂ + 1½″ between corners. A hub facing a spigot takes A + B. No two spigots connect. Enumerate the first two elbows and, when their total turn cannot yet reach the receiver direction, the third. Ignore the remaining depth cost after those compulsory distances, even if a later connection would be awkward. There are 215 starting sequences in this relaxation. These prefixes stand for any number of further elbows.

At 5″ only 319 → 326 → 326 (both spigots upstream) and 320 → 324 → 326 (last spigot upstream) survive this necessary condition with printed dimensions. With the Revit substitutions **all 215 fail**. Changing just the printed 319 A to 1.31″ consumes about another 0.089″ in the first construction. The second prefix is a separate possibility. A broad exclusion requires checking every permitted prefix under the chosen assumptions.

## Constructive upper limit

Use the first surviving prefix followed by three 324 elbows. For the first two connections, direct insertion gives 2.75″ and 2.1875″ between virtual corners. No pipe pieces go there. The first two turns share a plane and leave 7½° downward pitch. Give all four remaining axes pitch g = atan(1/48). To turn by 22½° at this pitch, use a change in plan bearing α satisfying

    cos α = [cos(22½°) − sin²(g)] / cos²(g).

Use bearings α, 0, −α, 0 or their reflection. Match the first of these to the 7½° direction by the dot product for another 22½° turn. Solve the difference of the two lateral run lengths from the remaining X travel. Fix the shorter spacing to 3¼″ and the middle longitudinal spacing to 4″. Solve the final straight from Z and the initial cut from Y. The first bearing is about 0.8326° off forward. The lateral runs each slope toward the outlet. Their extra travel consumes depth even as their X contributions cancel.

| Assumed dimensions | Required depth for these parts | Constructed depth at 3⅛″ short spacing¹ | Deck gap at 5″ with 3¼″ spacing |
|---|---:|---:|---:|
| Catalog | ≥ 4.98239″ | 4.99360″ | +0.00601″ |
| Revit A/B | ≥ 5.07158″ | 5.08279″ | −0.08318″ |

¹ Positive first bearing, sufficient depth rounded upward. There is an unresolved band narrower than 0.012″ between the lower bound and this nominal construction for each set. No such bracket has been established for a real job. Passing the calculation does not make a 0.006″ margin a practical allowance.

Run `node_modules/.bin/vite-node scripts/street.ts | python3 scripts/street_replay.py`. Python uses the five full pipe cuts and six relative rolls to rebuild all axes with a local moving frame, checks the two direct insertions, endpoint, orientation, minimum fall and first-hub height. All 1,024 examples close mathematically. 608 clear the inlet. These are deliberate variations of two constructions. They are not a field success rate. The TypeScript screen separately checks the bay, 1½″ spherical corners and sleeve radii, 2⅜″ OD pipe and non-neighbor pairs. Mating neighbors intentionally overlap. Actual spigot shoulder clearance, sweep profiles, exact fitting angles, access, joint assembly order, venting and allowed changes of direction still require confirmation. No joist or deck alteration is proposed.
