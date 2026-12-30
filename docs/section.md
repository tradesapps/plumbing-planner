# One shower, two paths

Open `/section.html`. Orbit from the shower to the vent through the wall. **All** follows the same branch out to the main. The wall stack has two open ends. The 3″ main has its own connections. They are separate in the model.

1. All nine sixteenth-inch marks fail at the first wall setting. Pick **Between marks**. A 4.59375″ connector and a different wall run leave only 0.000021″ of modeled radial clearance at the exit of stud 3. The pipe clears nominally and the extra ⅛″ diameter target fails. A change in the reading can easily swallow that gap. Try `/section.html?case=recut` directly.
2. Inspect the stud and turn, then switch to **As drawn**. Both ends of the upright, the shower and all drain cuts stay fixed. This changes the upper site measurements. The selected stack depth, holes and target are constant within each comparison. The wye height is free.
3. Add the near header, or try `/section.html?case=header`. Both return legs run through the solid header. Neither a different connector nor a more accurate reading at the studs rescues that layout. Clearing the checkbox assumes the space is available. It grants no permission to remove anything.
4. Inspect the far connection. The near turn requires about 5.76″ behind the ends. At the other end the center of the reducing wye lies about 54″ past the joists. Confirm both spaces on site before trusting this hypothesis.

## Scope

The [inclined shower](direct.md), [return](return-wall.md), [riser](riser.md) and [upper vent](head.md) share one coordinate system. See [fixed stud openings and uncertainty](studs.md) for the upper search. Replaying one packet checks from the drop and main up to the 2″ vent stack. The pinned vertical piece has 13.09519″ exposed between assumed socket lips. Compare both stop points exactly, retain each local screen and compare vertical extents of the two groups outside the upright. In this control the lower turn reaches at most the bottom stop plus 1¼″, above all the underfloor fittings. The upper group stays above the lower of the top stop minus 1¼″ and the bottom wye stop minus the 7″ sample stub and 1½″ radius. This separation check is specific to this control.

Synthetic dimensions throughout. The shower leans 1.19349°, the deck and plate openings are proposals, and the 401 takeoff represents a port layout only. The wood shows selected members and a strip of deck. The upper barrel and lower main stop at the displayed limits. No handling space, as-built fit, installation sequence, permission, code or field conclusion. A successful packet can carry an explicit allowance exception. Rejected marks and an occupied header do not exclude other paths.

## Checks

```sh
node_modules/.bin/vitest run tests/pass
node_modules/.bin/vite-node scripts/section.ts | python3 -B scripts/section_check.py
python3 -B scripts/section_check.py reach-section.json
python3 -B scripts/section_viewer_check.py http://localhost:3000/section.html
```

Seven saved examples from the twelve mode/site combinations reconnect with identical lower cuts and pins. These are variations on one control. The Python reconstruction uses the independent bearing and cut replay from `head_replay.py`. The browser exercise downloads two cases and checks their connections. Use a standalone HTML path in place of the URL to run offline.
