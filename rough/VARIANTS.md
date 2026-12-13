# Tight wall stress cases

Run from this directory with Python 3.10 or later. Use `python variants.py` for the
paired search and `python draw_variants.py` for the figure and CSV (Matplotlib).
Run `python -m unittest` for regression checks. The JSON includes coordinates for
the first passing layout for each case. Results describe a finite search, not
all possible layouts. See ROLL.md and LIMITS.md for the model and dimensions.

## Controls

The 48 cases include the original bathroom. All use the earlier provisional
8 ft board, 5.70 inch main depth, 1/48 grade, 2.875 inch branch envelope,
street 45 elbows, 22.5° effective entry threshold on both branches and the
assumed lavatory wet path upstream of the washer. No lower entry threshold
was used to rescue failures. The shower is vent-only. Joists are 1.5 inches
wide. Both spacing tests start with the bay centered at X=51, then move
the joist grid by −4 through +4 inches. Studs are 16 on center and move
separately. Fixtures and stack remain fixed unless explicitly varied.
Two combined cases move joists by ±1, washer and lavatory by ±2, toilet
away from the wall by ±2 and stack by ±16, using matching signs.

The first run connects the upper stack from the leftmost riser. The second
chooses the nearest header node with room for a jog or direct alignment.
Both stop at the first passing layout. The control has 25 fits and the
revised run 31. A new selector was developed after observing failures, so
these are development cases, not an independent validation sample. The six
recovered cases all change the vent pickup. For 16 inch joists shifted +1,
the two drops straddle the main. Taking off from X=50.42 leaves just 1.58
inches to the stack at X=52, overlapping the 2.375 inch envelope. Using
X=57.58 instead clears it. The main and the upper stack stay fixed.

## Limits

* 30 fits use the original bend options. One additional fit (toilet +2
  sideways) uses a 22.5° elbow, disabled in the saved job. This is a
  separate exploratory result. The solver can turn the closet bend in
  plan and approach the main through one elbow. Shorter shifts may leave
  inadequate fitting length for that strategy. More complex offsets remain open.
* The two neighboring toilet bays require a crossing inside this model.
  For a solid 9.25 inch deep joist the planner's depth/3 screen allows
  3.083 inches, below a 3.50 inch barrel even before clearance. Neither
  case authorizes drilling. Routes outside the cavity or structural changes
  require separate evaluation. Main envelope conflicts use the 4 inch proxy.
* Wall ports must clear studs. Straight horizontal stud bores and plate
  openings are still assumed available. In particular a 2.375 inch barrel
  can exceed the existing planner's 60% stud check on 3.5 inch framing.
  The fixed vertical shower vent cannot dodge a wall arm in this family.
* These rough fits do not validate structural changes, exact fitting bodies,
  wet-vent compliance, vent grading or construction tolerances. The experiment
  has not independently selected the drainage topology.
