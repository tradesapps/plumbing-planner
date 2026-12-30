# A graded vent above a held riser

Open `/head.html`. Start with Roll A, then switch to Roll B. The blue pipe keeps **both ends** from [the inclined shower trial](direct.md). The two 45° bends still reach the same mark at the same height. The second roll runs out of room on the other side of the wall. The centerline alone misses this.

Try three comparisons on the original example.

- `?case=turn` shows Roll B. Its 1¼″ fitting envelope crosses the wall by about 0.429″. Roll A has only 0.060″ to spare at the bends. Both are reasons to verify the actual profile.
- `?case=close` uses 2″ holes. The 1.900″ OD pipe needs about 1.932″ through 1½″ studs. The extra ⅛″ diameter target needs about 2.057″. Change the opening to 1⅞″ for a physical conflict or 2⅛″ for a conditional pass. Disable new holes to remove that option.
- `?case=face` puts the mark at the wall face. The open pipe would extend beyond the framed depth by about 0.95″. Restoring the center is a **different target**. The dashed line represents the requested plan coordinate only.

The example extends the original stud grid on 16″ centers. A local job uses its supplied grid and initially retains its stack X and depth. Both paths use a square trap with an inclined shower outlet, Revit stop lengths, a proposed 2⅝″ shower opening and a new tilted takeoff opening. This depends on the lower assumptions in [the reverse arm](return-wall.md), including space behind the wall and beyond the joists. The rise over the 24″ height mark is measured from the top of the deck. No height at the stack is prescribed. Both the flood rim and the required tie-in elevation remain unknown.

## Why two rolls?

A rigid 90° from plumb would leave a level line. Keep ¼″ per foot upward toward the mark. Write α = atan(1/48), c = cos(45°), d for the final plan heading and n for its left normal. The middle axis has vertical component c. Its component along d must be f = c(1 − sin α)/cos α for the second turn to be 45°. Its lateral component is b = ±√(½ − f²). Both signs matter.

Use two 1½″ Charlotte ABS 321 bends with center-to-stop A = 1.13″ in the Revit lookup or 1⅛″ in print, and 0.687″ socket depth. See [riser sources](riser.md). A connector cut L gives corner spacing S = 2A + L. For plan distance D the sideways offset is Sb. Rotate the bearing to the mark back by asin(Sb/D). Along that direction the remaining distance to cover is √(D² − (Sb)²) − Sf. Divide by cos α and subtract A for pipe from the second stop to the open end. The elevation follows from those two straight legs. Each result requires a forward leg and space for the sockets.

Check both wall faces, the next stud and the bend envelope before the first opening. Each **proposed** drill is square to the stud with its center on the line at mid-thickness. Different layouts can propose different holes. If u is the outgoing unit direction and t the thickness, the exact minimum centered diameter is (OD + t√(uy² + uz²))/|ux|. The extra test replaces OD with OD + ⅛″. The display lists remaining edge material, without treating it as permission. A hole reaching an edge or an envelope exceeding the wall is a separate issue from a tight pipe.

## Reproduce

```sh
node_modules/.bin/vitest run tests/pass/head.test.ts
node_modules/.bin/vite-node scripts/head.ts | python3 -B scripts/head_replay.py
python3 -B scripts/head_replay.py Reach-upper-vent.json
python3 -B scripts/head_viewer_check.py http://localhost:3000/head.html
```

The independent script bisects for the turn in plan, rebuilds from cuts, rotates the construction onto the requested bearing and checks the bores with the formula above. It also replays the lower route. The control crosses two lower shower hypotheses, two dimensional references, two hands, four cuts and three hole sizes. At the centered mark 12 of 96 trials retain the extra allowance and 12 more clear only the pipe. At the face none pass. These are related, synthetic challenges in a small family. This test does not cover pre-existing stud openings, structural or vent rules, other objects in the bay, installation, or the final fitting at the stack. An actual fitting might stop the branch short of the axis. A failed open-end trial cannot exclude that arrangement.
