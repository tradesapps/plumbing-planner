# Blind record 1 • predicted before opening the answer

**Prediction.** With the proposed deeper sink and disposal, the installer
will lower the cabinet wall entry, run left and connect lower on the
vertical drain. The specific fitting guess is two 45° changes in plan and
a sanitary tee on that drain. This is a human choice among frozen
geometry checks. The software did not infer the hidden pipe from a picture.

## Holdout

Home Improvement Stack Exchange [question 109831](https://diy.stackexchange.com/q/109831),
user 2513, 2017-03-07 03:08 UTC. Source is the public
[Stack Exchange data dump](https://archive.org/download/stackexchange/diy.stackexchange.com.7z)
with archive SHA-1 `1cb90b29a402aadcb6d4855e07bfac755ba380fc`.
Work from the initial body in PostHistory, type 2, and the original
annotated DxeaD photo. The live page can show the answer too. Do not
open it for a blind replay.

The screen looked for plumbing questions with dimensions, a later update
by the owner, completion language and photo evidence. It used automated
text matching, including words such as “installed” and “finished” in
follow-ups. This is a retrospective, deliberately selected example.
The analyst saw the original question and photo, follow-up dates, length,
image counts and completion indicators. No follow-up prose, drawings,
photos, third-party answers or linked solutions were displayed before this
commit. The owner answer dated March 22 is the holdout. If it does not
show completed work, record that failure of eligibility.

SHA-256 of UTF-8 XML attribute values after Python ElementTree decoding,
without stripping whitespace, and of the original photo bytes

- Initial Text `b34cc1d7e6517f2ea6129676e60f329e3808b6edae7621ac0b50fe3f7686245f`
- Photo `d5d7e20d3659054417a7575998280f18b3658ae18fdfe4a670363607151c2a57`
- Owner answer Body `baa510e40328db7c18ca06ea89e974e47872a602b7bae23f7a8d0fa5edbb8a01`

## What was known

For a new 10″ sink the owner estimated the disposal outlet center about
½″ below the old wall drain center and asked about a roughly 3″ lowering.
The marked photo shows the old two-bowl connection and a run going left.
The author suspects a tee out of easy reach to the left. This gives the
left-hand hypothesis a head start. Neither change is a final measurement.

Frozen revision `f8e56419ccd969cbf74f00cc730f670ceeda4c27`,
`src` tree `c34e0b60fcedf3389afcec82740cc5c0374e3f41`.
Run `node_modules/.bin/vite-node scripts/blind-sink.ts` and compare to
[prediction.json](prediction.json). It calls the existing `buildOne`,
`slopeBudgets` and `fittingVerdictShape`. Site constraints do not define
the rigid terminals for the three-elbow search. The frozen planner can
test fall and classify turns here. It cannot lay out a specific tubular
trap or determine the actual tee location from these inputs.

## Predeclared comparison

Set the old wall center at zero. Test a gravity installation, equal
nominal bore, no pump, and an arm starting no higher than the disposal
outlet. The front test uses available head as an upper bound. A real
trap, disposal elbow and connection can consume some of it. Test the
in-wall leg separately so backfall cannot be hidden in aggregate slope.

The reference scenario assumes a 12″ arm, 24″ leftward run, existing
¼″/ft fall, zero head spent before the arm, and a 1½″ drain. These lengths
and the pipe size are assumptions. Compare the actual surplus to zero
without granting a rounding allowance. At ¼″/ft the signed surpluses are

| Proposed change | Front | Inside wall | Both have fall |
| --- | ---: | ---: | --- |
| Keep both elevations | −0.75″ | 0″ | No |
| Lower entry 3″ | +2.25″ | −3″ | No |
| Lower entry and downstream connection 3″ | +2.25″ | 0″ | Yes |

Also vary arm length over 6, 12, 18 and 24″, left run over 12, 24 and
36″, existing slope over ¼, ½, 1 and 2″/ft, consumed head over 0, 1, 2
and 3″ and outlet over −¾, −½ and −¼″. The three actions pass the fall
screen in 0, 68 and 408 of 576 scenarios respectively. No probabilities
or code approval follow. Lowering only the entry requires at least 3″
of spare fall to the old receiver.

For a separate turn check, share endpoints 12″ forward and 24″ left in
plan with ¾″ total fall into an assumed 2″ stack. The planner flags the
single horizontal quarter bend and accepts the two eighth bends with a
3″ corner trim on each side. It chooses a reducing sanitary tee.
This uses angle buckets. Neither exact fitting envelopes, seat depths,
in-wall space, vent distances nor installation access have been tested.

## Scoring before disclosure

1. Score **wall change** independently. A demonstrably lower cabinet
   entry is a hit. Reuse at the old height or another exit is a miss.
2. Score **path** only if both the left run and its lower connection to
   the vertical drain can be verified. A new local stack, a different
   direction or an unchanged downstream junction is a miss.
3. Score **fittings** separately. Require visible or described evidence
   of both 45° turns and a sanitary tee. A different known arrangement
   is a miss. Unseen fittings are unknown.
4. A full match requires all three and sufficient measured endpoints
   and direction to replay the installed connection. Never credit an
   assumption, an unseen joint or another possible route as a hit.
   A changed appliance, elevation or non-gravity method counts against
   the forecast and calls for a separate explanation. Compare any
   measurements in the answer to the estimates. Do not infer inches
   from perspective without a scale in the same plane.
