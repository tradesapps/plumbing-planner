# Keep the existing hole

Start with the [wall-to-floor control](landing.md), stack X = 36, a 2⅝″ opening at X = 36 through both plate and subfloor, and the same receiving point and direction. The two 45° bands miss even the physical range [35.875, 36.125]. Can a third bend rescue it?

## Three 45° bends

**Excluded in the declared family.** Keep all three ABS 321 bends below the deck. The horizontal receiving pipe is graded ¼″/ft. Each intervening straight must drain at least that steeply. Allow every first roll, either direction around either bend, continuous cut lengths, and every stack location within the bore's plain-pipe clearance. Requiring the full first inlet hub below the deck and 4½″ minimum distances between successive corners suffices to exclude this case, together with the end and grade constraints. No assumed hub outside radius or arbitrary maximum cut is needed.

The [outer test](../src/triple/audit.ts) splits the first roll into closed intervals. The parameter t = tan(θ/2) ranges over [−1,1] on each of two half-circles, reflecting the forward component for the second. Rational functions enclose all first directions u. For the second direction v and fixed unit outlet w, solve

    u · v = v · w = c = √(1/2)
    k = u · w
    v = c (u + w) / (1 + k) ± (u × w) √((1 − 2c² / (1+k)) / (1 − k²))

Retain both signs. Near an uncertain denominator split further or report open. Eliminate the final straight with the Z endpoint, then the drop with Y. For the two remaining center distances d and e, require the two minimum lengths, final hub room along Z, first hub below deck, and X travel into the required interval. Include the maximum allowed Y component for drainage. Relax each linear inequality by using its lowest coefficient bounds and highest right-hand side, valid since both lengths are nonnegative. Exact integer elimination of e and d detects an empty intersection even when this relaxation gives the route extra space.

The test reuses outward-rounded integer intervals for all arithmetic including square roots. It covers the fixed position and the whole bare-pipe range in 22 boxes (12 terminal exclusions, maximum depth 5). Incomplete coverage returns open or budget, never an exclusion. No classification extends to a different fitting, a different first hub position relative to the deck or an alternative receiving point.

Run `npx vitest run tests/triple`. A separate construction rotates the three joints and then turns the final heading into the bay. The test retained all 380 boundary examples including their reflections. Those are mathematical controls for the necessary conditions only. Some can still fail other site checks.
