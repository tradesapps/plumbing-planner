# Through the joists

Open `/bay.html` after `npm run build` and `npm run preview`. Set the one-joist case to three elbows, then try four without changing the framing. Switch to two joists and repeat at five and six. Change only the opening diameter to see a reserve shortfall and a wood intersection with the same cuts. Use Plan for the shifts, Bore for a close view and Download calculation for the cut list and reconstruction.

![A cut through a centered bore](bay-joist.jpg)

## What is fixed

Inches, Y up. The two cut ends have forward tangents parallel to the inclined X axis. Their top datum is the joist top. The inlet is 3½″ below it. One joist is at X = 16 and Z = 4¼ at bore center. The two-joist case uses X = 16, 32 with Z = 3½, −2. The end is at Z = 0, X = 32 or 48 respectively. The joist depths and station locations describe synthetic controls.

The search uses signed 2″ ABS bends with immersed ends. Catalog inputs follow [the earlier reach work](reach.md), including the 324 catalog assumption that differs from BIM. Center-to-stop setbacks for 321 and 324 are 1½″ and ½″. Full insertion is ¾″. At a crossing a straight pipe must pass through the center, parallel to the graded starting axis, with at least 2½″ from that center to each fitting lip or free end. The crossing adds no socket or joint.

## What is searched

The plane falls with X at g inches per foot, with h = √(1 + (g/12)²). Use in-plane distances S = h ΔX and Z = ΔZ. At heading θ the pipe advances by (cos θ, sin θ) per inch and its fall is g cos θ / hypot(cos θ, h sin θ). Each pipe runs forward with fall ≥ ¼″/ft. The minimum is a scenario setting. No roll out of this plane, change of pipe size, socket freedom, branch or arbitrary bore heading is included.

Enumerate each signed list of up to six bends, partitioned at the joists with zero heading at each partition. For every span, subtract the minimum lengths required for the fitting faces and reserved straight ends. Nonnegative remaining lengths can reach a residual (s,z) exactly in real arithmetic when s ≥ 0 and s times the least and greatest direction slopes bound z. Any intermediate slope is a nonnegative combination of the two extremes. Seek the greatest common extra length before that split, to avoid placing every elbow at a limit. Each path represents an arrangement and a single choice of lengths. There can be infinitely many other cuts.

Rejoin straight segments at the crossings, subtract stop setbacks to get actual cuts, then reconstruct using only the starts, cuts and turns. The numerical replay threshold is 10⁻⁸ inch, not joint play. Each independent nonzero shift needs at least two turns because both headings must be zero. This gives an exact count exclusion under the stated rules. Rounding and remaining model limitations prevent treating a failed floating-point search as physical impossibility.

The horizontal bore has an elliptical pipe section, with major radius ½ OD × h and center drift ¾ × g/12 at the joist face. Compare both the nominal 2⅜″ OD and the requested extra ⅛″ diameter against the same hole. No drilling permission, fitting shell or joist capacity assessment is implied. Gray ends are reference tangents, with the cut boundaries shown in green.

## Reproduction

- `python3 scripts/bay_challenges.py` lays out controls independently before discovery. Only job data enters the search. Witnesses stay in tests.
- `npx vitest run tests/bay` replays the planted controls and newly found answers, checks cut or bore perturbations and a limited search.
- `python3 scripts/bay_viewer_check.py http://localhost:3000/bay.html` exercises a production preview using Python Playwright and Chromium at desktop and phone sizes.

## Independent comparison of the centered family

Run `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 scripts/bay_reference.py` with SciPy. The Python program enumerates the Cartesian product of signed turns, then inserts holes in all ordered positions where the heading is zero. Its linear programs use actual cuts as variables with socket and reserved lengths as lower bounds. This differs from the browser's recursive turn generation and direct slope-cone calculation. The independent program also reconstructs every successful cut list in three dimensions. Both share the physical assumptions.

At the first comparison, 108 jobs (eight frozen controls and 100 constructed jobs) produced 120,930 legal signed partitions. There were 15,919 distinct per-span linear programs. All 732 returned sequences agreed, as did the 57 jobs with no centered path through six bends. Largest reconstructed end error was 1.44 × 10⁻¹⁴ inches or less. Success here refers to centerline placement before the bore diameter test. These are deterministic numerical comparisons on a selected set. They give neither an estimate of field reliability nor a guarantee that a hole must be crossed at its center.

## The center assumption fails as a proxy for fit

At `/bay.html?case=offset`, the hole is 1/32″ off the centerline of the two cut ends. Select **Use bore space**. A single straight pipe with length √1025″ passes through. Its radial room after the requested allowance is at least 0.022″. At `/bay.html?case=edge` the center is 9 1/32″ across. Four elbows miss the centered goal but a four-bend solution reaches the other end within the opening. No endpoint, joint or piece of wood moves.

For a given list of turns each span admits a continuous interval of lateral shifts. Add this to the previously reachable interval, then intersect with the usable part of the next hole. On the return pass choose a crossing consistent with the already chosen next station. The final witness comes from assembled cuts, with clearance recomputed at the resulting lateral positions.

The [original circle comparison](bay-circle-baseline.json) labeled one crossing unresolved where the independent reference found a solution. At 0.0577″ off axis the conservative enclosing circle touched wood before the actual ellipse. The refined test uses the ellipse directly. For the pipe section with semiaxes a and b and displacement (u,v), the squared distance to the farthest rim point is bounded above by

    u² + v² + b² + t + (ua)² / (b² − a² + t) + (vb)² / t

for every positive t. Complete the squares on the unit circle. Equality occurs when (ua / (b² − a² + t), vb / t) has norm one. Bisect on this monotone norm. Normalize the candidate to also get a lower bound. The maximum over the wood thickness occurs at a face by convexity. Use a guarded inner width to place the pipe. Keep a separate outer bound so near-tangencies can stay unresolved.

Run `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 -B scripts/bay_slide_reference.py`. The reference maximizes distance over ellipse angles and solves all cuts and absolute crossing positions jointly in one linear program per arrangement. The 0.0577″ offset leaves about 0.000134″ after the allowance, a mathematical distinction far below construction precision. Keep checking actual clearance, access and uncertainty.

## Accounting for a negative

The second pass in `src/bay/audit.ts` addresses a narrower question. Do *any* permitted continuous lengths and lateral crossing positions exist with the selected elbows, grade plane, forward headings and straight reserves? The three choices are centerline only, physical OD, or OD plus the requested ⅛″. **Ruled out in this plane** applies only to the indicated choice, through the selected count. The full allowance can fail even when a route physically clears. Try `/bay.html?case=miss`, choose two bends and **Use bore space**.

1. Enumerate every signed string independently using a base-four counter. Keep all forward lists with parallel final axes, then every ordered split at a zero heading. Repeated splits allow one long unbroken pipe. This pass visits even the sequences that the fast solver discards on grade.
2. Bound the direction components of the allowed multiples of 22½° using square roots of integers and rational operations. Calculations use integer endpoints with 40 fractional bits, rounded outward after each operation. Reject grade only if even its upper bound cannot meet the minimum.
3. At each station overestimate the available space. A real opening must accommodate any one chosen rim point on the pipe ellipse. Choose a useful rim point from the numerical calculation, then restore its unit parameter using (1 − t², 2t) / (1 + t²). Bound the allowable lateral offset from that point with outward rounding. A poor choice leaves a larger possible interval. It cannot rule out a true fit.
4. Subtract only the compulsory lengths for the lips and straight portions. If even the upper remaining distance is negative, reject for length. Otherwise propagate the entire possible lateral interval from the previous station through the extreme slopes. Require overlap with the next opening or endpoint. This is a necessary condition. An overlap does not prove a solution.
5. Issue a scoped exclusion only when enumeration finishes and every partition fails a necessary check. An interrupted pass, an unresolved interval, or a disagreement with a constructed witness cannot issue this exclusion. The checkbox under **What did we search?** demonstrates a stop after ten assignments per pass.

The two independent Python suites also assert that every linear-program witness survives the outward checks. Neither the audit nor the numerical reference establishes a result for an angled crossing, a change of plane, an alternate part, or a field measurement that differs from the input.

## Cross at an angle

![Same openings with oblique pipe](bay-diagonal.jpg)

Try `/bay.html?case=diagonal`. A separate synthetic case uses three 1½″ × 11¼″ joists with Ø3½″ openings at X = 16, 32, 48 and lateral coordinates 3¼, 6½, 3¼. The same fixed 64″ run has no straight-across placement through six bends. Allow ±22½° at a joist and four bends suffice with the full allowance. Switching the diameter to 3¼″ makes this an allowance exception. It does not authorize any drilling. **This case assumes sixteenth bends are available.** The original measured bathroom settings disallow them.

The revised generator can put a station on a continuous run at a heading of 0 or ±22½°. The solver carries the incoming heading across each split. For a lateral shift from the opening center, resolve that shift parallel and perpendicular to the YZ component of pipe direction. At the farther face the magnitude along the major axis adds to the center drift. Reconstruct the actual crossing by intersecting the pipe line with each joist mid-plane. The independent outward rejection pass uses the farthest major-axis tip as one necessary check for oblique travel. This can leave an unresolved band.

Run `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 -B scripts/bay_slide_reference.py --angle`. The angular reference used seven jobs and 14,377 partitions, 59 feasible assignments and one empty job. No discrepancy. Maximum numerical endpoint error was below 1.43 × 10⁻¹⁴″. This is a family comparison on synthetic framing. Neither signed fitting count nor these cut lengths guarantee assembly access.
