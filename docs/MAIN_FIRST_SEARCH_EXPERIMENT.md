# Main-first search experiment

## Purpose

Test whether a bounded, rule-driven search can find useful DWV layouts from geometry without being given the winning topology, tie stations, or crossing order. This is an algorithm experiment; it does not change the application router or claim that the current code covers every applicable plumbing rule.

The experiment starts on a clean branch from `main`. The earlier `experiment/rough-discovery` branch remains available as a source of candidate checkers, data, and test cases. Bring pieces over only after their value to this search has been demonstrated.

## Search hypothesis

The main drain is a useful backbone to enumerate first. Its slope, joist crossings, structural openings, and available room for offset fittings constrain many later choices. For each candidate backbone, freeze its route and planned holes while the downstream search tries fixture branches and vents. If those routes fail, use the failure evidence to prune or refine the next backbone iteration.

The search is a loop over main-route candidates, not a single irreversible choice:

1. Generate a coarse set of main-drain routes.
2. Check each route's slope, hole locations, structural limits, and fitting space.
3. For each surviving route, search fixture branches, drain topology, vent topology, wye positions, rolls, and crossing order.
4. Record the failing constraints and the variables involved. Reuse a failure to prune a later candidate only when the checker proves that the same constraint applies to that candidate.
5. If the coarse search finds no complete layout, refine the relevant ranges and repeat from the main-route stage.

The first implementation should be exhaustive within its declared discrete candidate set, or explicitly report `budget exhausted`. It must not turn a missed grid point into an infeasibility claim.

## Initial candidate domains

- Hole stations begin at 12-inch increments along the route.
- Within a 16-inch on-center joist bay, try lateral positions at 2-inch increments, roughly seven interior positions before structural filtering.
- Search pipe elevation from its allowable lower and upper bounds. A 2-inch vertical move is a coarse proxy for an offset made with a pair of fittings, not permission to move the pipe by 2 inches without checking the fittings.
- For each paired 22.5-degree or 45-degree fitting move, use actual catalog dimensions and verify center-to-end take-up, connecting pipe length, and available slack at both ends. A 1-inch adjustment is a candidate only where the remaining straight run can absorb it.
- Search main-drain routes within the bay, including bounded paired-fitting shifts. Track the number and cost of such moves so complex routes remain visible and rankable.
- Try the smaller drain and vent routes against each frozen main route. Search nearby vent connections first, normally up to five bays; a `Try Harder` pass can expand the vent horizon to 15 bays and refine positions to 1-inch increments.

For the selected UPC profile, 3-inch and smaller horizontal drains require at least 1/4 inch per foot (2.083%). The 1% exception applies only to pipe 4 inches or larger where impracticality is established and the AHJ approves it. Search preferences such as a 2% to 4% band must remain distinct from the code minimum and any approved exception.

Representing route coordinates as ranges may reduce duplicate work. Grid points can guide candidate generation, while exact fitting geometry and rule checks decide whether each concrete route works. If the final unresolved range is narrower than the current resolution, report that limitation.

## Independent evaluation

The search generator and verification code must remain separate. The verifier checks each completed candidate from its geometry and job facts, not from legality flags supplied by the generator. UPC rules, geometry, structural penetrations, and input completeness should return separate findings that a report layer combines.

The first success gate is about search coverage within a stated model, not all plumbing code:

- Recover every independently known feasible reference layout in the evaluation set at normal or expanded search resolution.
- Have no false passes in checker mutation and replay controls.
- Add fixture and framing variants through input data, with no fixture-specific routing exception.
- For a fully enumerated finite grid, distinguish `no candidate in this grid` from a proof of infeasibility over the whole grid. Report `budget exhausted`, `unsupported`, and missing inputs separately.
- Track topologies and geometric candidates examined, runtime, refinement level, and which rules rejected candidates.

Evaluation cases should include open-basement routing, the tight-wall study, existing joist-shift variants, fixture and vent-bay offsets, multiple joist spacings, and a wall-parallel-to-joists case with blocking. Use known solutions as positive controls and independently checked conflicts as negative controls. Keep the measured bathroom separate from provisional photo estimates.

## Promotion decision

After the search meets the coverage gates, review reusable checkers, catalogs, and input schemas from `experiment/rough-discovery`. Port only those pieces whose behavior and limitations are understood. A good candidate-search result alone does not establish UPC compliance; the applicable UPC rule tree and the geometry/structural verifiers need their own coverage evidence.
