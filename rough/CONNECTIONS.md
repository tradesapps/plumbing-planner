# Tight-wall connection study

Run in this directory with Python 3.10 or later. No production or saved-job files are changed.

1. Run `python compare_connections.py` for the comparison with the preserved variants.json baseline. If absent, the script computes the baseline instead. The fresh search never reads old plan coordinates. The previous 48 jobs, output geometry and statuses were also reproduced by variants.run before this comparison.
2. Run `python -m unittest` for the checks, including replay of the exported candidates, removal of a required vent link, and controls limiting offsets.
3. Optionally run `python draw_connections.py` with Matplotlib to draw the new solutions. The left panel uses the original case with a newly selected drop position.

## Findings

The baseline and expanded search each include one exploratory +2 inch lateral toilet move with a 22.5° elbow disabled in the saved job. Using the saved bend options the counts are 30 and 33. Including the exploratory turn they are 31 and 34. All three gains keep fixed inputs. The constraints and datum in VARIANTS.md remain in force. The 22.5° minimum *entry elevation* remains an experimental assumption independent of that elbow option.

* For −1 and −2 inches of stud shift the washer drop moves right, then its drain moves left below the wall and returns toward the main after passing the first tie. The other branch moves sideways once. Limiting either branch to the prior search pattern loses both cases.
* Moving the shower vent to the adjacent bay on the left puts it at X=54. Both drops can straddle it when each branch can shift once. The closest modeled nonincident clearance is about 0.029 inch.
* The selected new solutions have 0.023 inch below the assumed floor boundary and about 0.013 inch beyond the assumed quarter-inch blocking buffer. These are nominal spatial fits only. The earlier 0.30 inch pipe clearance is not a tolerance guarantee.
* In each passing case a second vent layout was found. It merges two adjacent risers at 54 inches, then the third at 60. The common-header solution works for all three gains. The alternate vent junctions did not account for the gain.

## Search boundaries

The input wet_index is removed. Fixture eligibility is data, with the lavatory the only bathroom-group wall port. Both tie orders are considered. The experiment screens the following arrangements before generating detailed routes.

* A shared wet drop carries the washer on the wet path. The project excludes that combination.
* With a shared drop and an independent straight dry riser, the two wall arms form a continuous barrier across the available joist bay in the single-plane model. This does not rule out a different wall depth, vent boundary or additional offsets.
* Merging below the floor using two successive rolled wyes, each returning to a parallel graded feed, consumes at least 3.992 inches of relative rise. Only 2.263 inches are available above the main extrapolated to the wall after the branch envelope. This uses the shortest catalog leads and the provisional 22.5° effective threshold on both entries.

These are rejection tests. Only the separate-drop family reached coordinate generation. Other merged geometries have no generator here. This is not general drainage topology discovery. Sampling the lower, middle and upper tenth-degree roll values and half-inch transverse increments from 3 to 6.5 inches trades resolution for a larger set of paths. This is a paired comparison of cases, not a superset of the original numerical grid. The checks count the first fit, not an optimum. Numbers in the JSON for rejected candidates are partial because of early stopping. See ROLL.md for the idealized fittings, structural, code and tolerance limitations.

## Remaining misses

Five wall-port conflicts, three main/joist conflicts, three lateral toilet offsets, two adjacent toilet bays and one shower vent blocked by a wall arm. Only for wall-port conflicts, the sensitivity study tries one changed outlet at a time, in 0.25 inch steps up to 2 inches. These suggestions are excluded from the primary counts. They achieve mathematical clearance with the assumed sizes, not installation clearance. They require field confirmation. No drilling or fixture moves are authorized by these results.
