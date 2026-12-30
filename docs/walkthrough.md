# Can an empty search rule out a route?

Open `/tour.html`. The four chapters use the working 3D solvers. Each chapter
starts with a repeatable setup. Switching chapters reloads the model. Download
a clear layout before leaving if you want to reopen your pins later.

1. **Find a route**. In A05 choose **1° steps**, then **Guided**. The
   endpoints stay fixed. The second method splits the roll range and recovers
   the connection. Try the other four examples. All five come from a set of
   72 synthetic positive controls.

   Two further challenges are available in this chapter. For **B26**, choose
   **At least ¼″**, **Charlotte Revit tables** and **Try a fourth elbow**.
   The same second-center window admits a different route. For **A03**,
   choose the same gap and tables, then **Test ±1/16″ outlet height** and
   **Test all three axes**. Pin the drop, change all three offsets and switch
   to the catalog. Both ends of the gold pipe stay fixed. [Scope and
   limits](triple.md#surveying-the-outlet-in-three-dimensions).
2. **Check the limit**. A different elbow order in the same bay reaches
   4,096 intervals. Choose **Same point · body check** to enforce the trial
   elbow shoulders and exclude that order. Lower the receiver by 0.326″ to
   reach a different end. Its nominal gap of about 0.00001″ is far too small
   to rely on in a wall.
3. **Pin the pipes**. Pin A and B. Select 1.571″ of extra depth. Release
   only A. Compare 1/32″ marks with the finer search. A nominal choice with
   inadequate stud allowance stays separate from a full choice. Use
   **Download layout** and then **Open layout** to verify a saved selection.
4. **Test the wall**. In P02-2 choose **Hold stack height**, then **Test
   measurement error**. See the difference between one fit at nominal
   readings and one arrangement that works throughout the stated error
   range. Try the loose wye. Lowering it 1/64″ is the smallest successful
   marked movement with the extra 1/16″ of space. It requires changing both
   stack stops. This last calculation leaves the nominal drawing and download
   alone.

The two sections use synthetic geometry and rigid nominal fittings. They make
no determination about approval, joint flexibility, actual access or
unmodeled systems. The negative checks cover the named family and constraints
only. See [the hidden returns](triple.md) and [the shared wall](tandem.md).

## Start with a decision

The first chapter has four shortcuts. Each opens the same underlying
measurement and fitting controls. Select **All controls** to return to
the original experiment.

| Start | What to try | What the comparison establishes |
| --- | --- | --- |
| `/tour.html?example=A14` | Restore original elbows | The first drop stays fixed. A fourth elbow holds the center mark where three cannot cover the measurement range. |
| `/tour.html?example=A17` | Inspect high and far outlet, then try a shorter drop | The pinned reading fails for any number of these Revit hub elbows. A different drop makes the same outlet reachable. |
| `/tour.html?example=B26` | Switch to Revit | Four height ranges work with printed dimensions. Two are verified with the table values. The other two are open. |
| `/tour.html?example=B05` | Request ¼″ between hubs | The overshoot works at ⅛″ and misses the larger preference even with more elbows in this model. |

A17 shows a conditional exclusion. B26 shows an unfinished search.
Neither establishes that a bathroom has no physical route.

## Package and verify

Run from the project root. Use an output path where you want to keep the
single standalone file. The document includes the application, local controls
and license notices. No server or installation is needed to use it.

```sh
node scripts/package-tour.mjs /tmp/Reach-walkthrough.html
python3 -B scripts/tour_viewer_check.py /tmp/Reach-walkthrough.html
python3 -B scripts/tour_viewer_check.py http://localhost:3000/tour.html
python3 -B scripts/examples_viewer_check.py /tmp/Reach-walkthrough.html
python3 -B scripts/examples_viewer_check.py http://localhost:3000/tour.html
```

The local browser check supplies the HTML from memory on each navigation
with networking disconnected. It checks the route exports in Python and
compares the pinned lower pipe before and after changing the vent.

## From a solved drawing to two short cuts

Open `/transfer.html` or the standalone **Reach-two-cuts.html**. Compare
the original full-precision drawing with the nearest 1/16″ marks on only
the two short connectors. The two outer pieces may be cut to length.
The receiving point and direction stay fixed. Tap **Fixed ends and
placement limits** to inspect the actual target and any second-center
constraint. A placement interval constrains the center of a bend. It
does not represent a slot wide enough for the fitting itself.

| Case | What to compare |
| --- | --- |
| A05 | **Hold cuts** puts the hub faces in contact. Each 1½″ pipe fills two ¾″ seats. Open the limits to see how another order would overlap the assumed shoulders. |
| A22 | The endpoint miss is only 0.013456″. No listed triple closes it with both short pieces held in order. **Original** restores the working route. |
| A20 | **Hold cuts** changes the elbow order. **Next marks** changes a connector instead and keeps the original order. |
| C15 | The modeled corner balls touch even with exposed pipe. Verify the molded profile. Compare **Next marks**. |
| C18 | The larger miss of 0.052871″ is recoverable before cutting. **Next marks** shortens the second connector by 1/16″. |

The page replays saved cuts and rolls. It checks the two ends, center
window, fall and assumed clearances before drawing each route. An exclusion
shows the two ends unconnected. Contact is displayed for diagnosis only.
Values in the panel are rounded for reading. The solver uses the full stored
values. See [the recorded inputs, outputs and independent checks](../tests/triple/returns/README.md).

```sh
node scripts/package-transfer.mjs /tmp/Reach-two-cuts.html
python3 -B scripts/transfer_viewer_check.py /tmp/Reach-two-cuts.html
python3 -B scripts/transfer_viewer_check.py http://localhost:3000/transfer.html
```
