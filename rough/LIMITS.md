# Tight-wall feasibility filter

Run from this directory with Python 3.10 or later.

1. Run `python benchmark_limits.py` to compare exact survivor sets and winners with filtering disabled and enabled.
2. Run `python wet_sweep.py` to hold the winning washer route fixed and vary the lavatory roll alone. Then run `python plot_limits.py` for the diagram (requires Matplotlib).
3. Run `python -m unittest` for the independent geometry and rejection checks. See ROLL.md for assumptions, dimensions and limitations.

The filter rejects a branch before constructing a network when its projected rise plus the extra fall required by its offset exceeds the headroom, its entry is too shallow, or its elbow or drop intersects framing. Other possibilities still need the coordinate checker. The test is specific to parallel approaches, a straight fixed main, 45° fittings and the assumed envelope. Change the dimensions, constraints or route family and recompute the bounds. Do not hardcode this wall's angles.

On the original independent-angle grid with 22.5° effective entry required for both branches, the 3D checker ran 1,872 times instead of 62,088 and recovered the same 1,248 layout tuples. In the hub control, all candidates failed the vertical bound before construction. Prefilter counts include candidates that the later ordering check could also reject. Audit counts measure actual geometry evaluations. Times in the JSON are single runs.

In the separate wet-only sweep, the washer retained its passing 31.4° roll. The wet branch could move its drop as its angle changed. Waiving the provisional 22.5° entry threshold for this diagnostic left a 24.8° to 32.6° sampled range. At 30° the wet branch has 0.177 inch to the stud and 0.163 inch below the floor. Other pipes have less clearance. The opening at the junction is not modeled. The filter proves no claim about the invert, plumbing code or physical tolerances. The base project uses a Washington UPC profile. The state Chapter 9 amendment at https://app.leg.wa.gov/WAC/default.aspx?cite=51-56-0900 concerns circuit venting and does not supply a wet-wye angle.
