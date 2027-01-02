# From fixtures to a shared drain

Open `/network.html`. The page solves from the inputs on this machine. **Save evidence** records the input, choices, selected layout, checks and search conditions in JSON. The public examples are synthetic. The two post-reveal field inputs and comparison documents stay private. See [the baseline](network-baseline.md) for the unchanged replay at `28d19de`.

## The shortest useful walkthrough

1. In **Design**, keep the initial settings. Use **Plan** for the shared drain and **Side** for elevation. Pick a pipe or table row and press **Focus**. The dark blue runs drain to the stack. Green vent arrows point back toward the trap, showing how condensate drains. Orange marks represent nominal fittings. The shell overlay shows the clearance model.
2. Compare **Floor wye · 11 parts** with **Wall route · 13 parts**. The wye saves 81.29″ of centerline and 11 penetrations overall. It needs a joist hole. Turn joist bores off and search again. The wall option remains. These figures compare centerlines at the same boundaries, including stack and vent. Nominal cut totals are separate.
3. Try **Feed**. A final fit and a clear local seating stroke are insufficient to establish installation. In a closed room three long vent cuts cannot be staged straight through already-framed, already-bored walls. An open end, earlier installation or additional couplings could change the result.
4. Reset, change **Vent target** to **Above lav** and find routes. This explicitly supplies a new upper connection 60″ above the floor, centered over the nominal lavatory wall entry. The floor choice now uses seven fittings. This is a different boundary condition. Confirm the continuation, wet vent arrangement and physical sequence.
5. The original **Swap**, **Side wall** and **Opposite wall** presets keep their original fixture coordinates. The new Design example moves the closet forward and changes the side stud phase explicitly. Its success does not change the preset results.
6. **Four inlets** compares joining the branch early against separate connections. **Overshoot** changes the offset without changing end directions. **Work limit** and **Missed route** distinguish a stopped search from a geometric exclusion.

## What the planner needs

The bathroom input specifies a flange center, trap arm start, closet and lavatory service, receiving stack and upper vent boundary, room extents, wall and joist geometry, and drilling policy. The editor exposes a subset. It assumes a 112 × 96″ room, front stack at X 40 / Z 1.75, 3½″ walls, 1½″ members on 16″ centers, 9¼″ floor depth, top Y −0.75, first joist X 4, stack Y +60 to −15, fixture load 3 + 1 DFU and no existing stack load. Y is up, X runs right and Z runs back. The lavatory trap starts 12″ off the wall center at Y 17.5. The flood rim is a 36″ trial. The solver chooses arm offset, grade, turns, wall direction, tie-in height, common pipe and vent link.

An arbitrary incoming service also needs a heading when the stub already exists, actual diameter, elevation and load. Unknown directions on side inlets are free only on the sampled families. Unknown loads are explicitly geometry-only. Unknown elevation is not free adjustment of a pin. No size may reduce downstream. The horizontal load table is a screen, not a complete vertical stack or vent sizing rule.

## What happened

| Trial | Result | What remains uncertain |
| --- | --- | --- |
| Design, WC Z 24 and first side stud 8 | 459.171″ centerline. One 3×3×1½ #601 joins the 1½″ line into the 3″ closet leg at Y −6.775. The closet enters the stack at −6.964. The vent returns at +48.021. | One proposed 2.057″ bore through J52 and 12 through studs, plus vent loop access. |
| Same fixture and stack boundaries | Wall route, 540.461″. The lavatory enters the stack at Y +6.917. | 24 proposed stud holes. Six straight cuts lack staging space under the closed-room test. |
| Design with separate overhead terminal | 282.129″ and seven fittings. Only one bored member. | Assumed additional vent terminal. Hand access, plates, field measurements and code checks remain. |
| Swap | J52 separates X64 from X40. A continuous 3″ run in the specified floor must cross its plane. | This exclusion needs the full-depth, full-span joist, no large hole, no end run and no route above or below. |
| Side wall | 11 fittings, 12 stud holes. Lavatory entry +8.844, WC entry −6.797, return +46.156. | Nominal sockets, stud holes, vent closure and straight feeding. |
| Opposite wall | No complete choice. The displayed wall trial clips the rear corner stud. At a different first side stud of 8″, the same spacing admits 13 fittings and 24 holes. | Measure the actual first stud. No global exclusion. |
| Four inlets | 229.088″ shared versus 264.917″ separate. Both use one #102 and three wyes. A pad reverses the preference. | Actual prices, work and access could change either ranking. |
| Parallel 1½″ ends | A ¼″ offset takes #324, #321, #324. The middle turn reaches X −1.243. A 2″ offset needs only two #324s. | The smallest first angled link travels at least (2 × 1.187 + .25) sin 22.5° sideways. This bound covers these hub bends only. |

## Search and limits

- General search tries a directed run from each drain to the outlet, then splits existing straight legs at candidate junctions. It tests 0–3 bends on the initial run, up to two into a host, or one on an unpinned first heading. Cone intersections preserve both rolls. Linear elimination solves closure, contracts free cut intervals against minimum seats and samples remaining freedoms. Shortlisting, partial-tree pruning, roll sampling and work limits all permit misses.
- Fixture proposals additionally sample closet depths, trap-arm offsets, both wall paths, direct below-floor routes and a wye on a sufficiently long straight closet leg. The wye generator samples three station choices and three final offsets. Perimeter routing assumes 90° corners, accessible corners, nonbearing stud boring and a stack chase. The output is a planning study of the local branches and the stack between two boundaries, not the rest of the building.
- Each assembly carries real catalog stop reservations, socket depths and accumulated loads through the entire tree. #400 uses the repeated A dimension for both horizontal and lower seats. #401 uses printed A/B/C as side, vertical span and below. A reversed vent tee swaps the axial seats. #319 takes the ABS values on DC-DWV p.31. One straight #102 per link may be added at mid-clearance. The catalog subset, mouth and radius models, bend roles and actual molded axes need confirmation.
- Fall is measured on each straight from the actual 3D endpoints. Gravity must achieve ¼″ per horizontal foot. Only an explicit 4″ alternative can test ⅛″ with an approval warning. A room or explicit nominal-pitch sensitivity may differ from nominal by up to 1.194°. The actual connection remains unresolved whenever axes differ. This is no permission to flex joints.
- A tee or wye is one physical fitting. Pipe cylinders, hub cylinders and trial virtual corner balls use OD/2 and OD/2 + ¼″ respectively. Flat axial ends share seats. The separating-plane screen is conservative and can discard a real route. It does not certify a molded shell. The #102 is represented by its two occupied halves.
- Bores are normal to the member. For pipe radius r, normal component c and member thickness t, diameter = (2r + t sqrt(1−c²))/c + ⅛″. Check full depth, not just one face. Joists require diameter at most depth/3 and 2″ clear to top and bottom. Stud tests assume nonbearing, at most 60% and ⅝″ edge. The trial reserves 2″ between openings. No structural approval, nail protection, plate layout, firestop or site survey is implied.
- Each local stroke translates a fitting one outlet insertion depth, checking the continuous swept projection against framing and its downstream chain. Feed separately stages an entire unbent loose cut before its first hole from each end. Room sides are closed, other runs are absent and distances are capped at the required cut. Neither screen proves a full assembly sequence.
- The editor ranks a returned vent and clear local strokes first, then fewer fittings. The other menus compare conflict count, cautions, fittings, bores, centerline and spare length. Length is a comparison metric, not a price or proof of global optimality. Rejects, partial layouts and holds remain visible.

## Reproduce

```sh
node_modules/.bin/vitest run tests/network tests/junction-sizes.test.ts
node_modules/.bin/vite-node scripts/network.ts | python3 -B scripts/network_check.py
npm run build
python3 -B scripts/network_viewer_check.py http://localhost:3000/network.html
```

The last command assumes a server for `dist` at that address. The viewer checker also accepts a standalone HTML path. The independent Python replay reconstructs ports, travels, loads, cut lengths, junction angles and both bore faces. It checks chosen placements. It does not rerun the search or certify its rejected regions.

## Challenge the misses

A separate forward generator uses seed 187319. It makes 48 two-wye networks, each with three inlet poses, an outlet and no obstacles. The 12 tight controls only became a positive set after accounting for the model’s trial hub radii. Earlier generator drafts with overlapping shoulders were discarded before scoring. All 48 construction paths pass the screen and the independent replay. The search process receives the terminal file alone.

| Bends on test arm | Positive controls | Recovered at 15° |
| --- | ---: | ---: |
| Direct | 12 | 12 |
| One | 12 | 12 |
| Two, ordinary spacing | 12 | 12 |
| Two, tight | 12 | 5 |

All 12 tight controls return a layout at 2° with the same 3,000-path budget. 11 of 12 finer searches still hit the budget. The 41/48 first-pass score stands. These are constructed positives in one family, not a field reliability estimate. The UI shows tight2. The two-degree pass can recover a path even when finer enumeration is incomplete.

```sh
D=$(mktemp -d)
python3 -B scripts/network_controls.py "$D"
node_modules/.bin/vite-node scripts/network-challenge.ts confirm "$D/terminals.ndjson" "$D/witnesses.ndjson" | python3 -B scripts/network_check.py
node_modules/.bin/vite-node scripts/network-challenge.ts 15 "$D/terminals.ndjson" > "$D/coarse"
tail -n 12 "$D/terminals.ndjson" > "$D/tight"
node_modules/.bin/vite-node scripts/network-challenge.ts 2 "$D/tight" > "$D/fine"
python3 -B scripts/network_check.py < "$D/coarse"
python3 -B scripts/network_check.py < "$D/fine"
```
