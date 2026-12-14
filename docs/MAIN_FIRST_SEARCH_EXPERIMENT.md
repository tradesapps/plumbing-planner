# Main-first search experiment

## Purpose

Test whether a bounded, rule-driven search can find useful DWV layouts from geometry without being given the winning topology, tie stations, or crossing order. This is an algorithm experiment; it does not change the application router or claim that the current code covers every applicable plumbing rule.

The experiment starts on a clean branch from `main`. The earlier `experiment/rough-discovery` branch remains available as a source of candidate checkers, data, and test cases. Bring pieces over only after their value to this search has been demonstrated.

## Search hypothesis

The main drain and vent backbone are useful roots to search first. Their slopes, joist crossings, structural openings, vent reach, and fitting space constrain many later choices. For each backbone domain, search fixture branches and vents. A failed branch returns its limiting constraints to the next loop, which changes the relevant part of the backbone instead of blindly repeating the full search.

Search is staged so useful candidates appear early while the final result still accounts for the declared domain:

1. **Strict, coarse:** existing holes only, no bump-out, and a configurable generous clearance target. Generate main-drain and vent backbones, then route the fixture branches.
2. **One project change, coarse:** branch from the strict search and try each change separately, such as a new structurally permitted hole, a bump-out, or moving blocking or an outlet. Keep the UPC and structural hard rules active.
3. **Two changes, coarse:** combine changes when single changes fail. Use checker findings to prioritize combinations that address separate blockers.
4. **Refined search:** shrink the increments on the remaining promising ranges toward 1/4 inch, and allow multiple priced changes in the final tier. A 1/4-inch step is the accepted practical decision resolution; ranges must preserve feasible positions between grid samples, and the final checker must verify concrete routes.

Run these tiers as loops over the same backbone-first search. A strict coarse miss is `not found at this resolution`; it is not strict infeasibility. A claimed minimum change requires the strict domain and cheaper relaxation tiers to have been searched to the declared final resolution. Code exceptions are a separate explicit opt-in tier, never a silent weakening of the UPC profile.

Each candidate range carries its linked constraints: grade couples fall to distance, and paired fittings couple offset to fitting take-up and the pipe length available at both ends. Disjoint legal hole regions remain disjoint. A checker may prune a range only when it proves that no value in that range can satisfy the rule. If a range remains uncertain at the declared resolution or a budget cutoff, report it as unresolved rather than infeasible.

## Initial candidate domains

- Hole stations begin at 12-inch increments along the route.
- Within a 16-inch on-center joist bay, try lateral positions at 2-inch increments, roughly seven interior positions before structural filtering.
- Search pipe elevation from its allowable lower and upper bounds. A 2-inch vertical move is a coarse proxy for an offset made with a pair of fittings, not permission to move the pipe by 2 inches without checking the fittings.
- For each paired 22.5-degree or 45-degree fitting move, use actual catalog dimensions and verify center-to-end take-up, connecting pipe length, and available slack at both ends. A 1-inch adjustment is a candidate only where the remaining straight run can absorb it.
- Search main-drain routes within the bay, including bounded paired-fitting shifts. Track the number and cost of such moves so complex routes remain visible and rankable.
- Try the smaller drain and vent routes against each main-backbone domain. Search nearby vent connections first, normally up to five bays; a `Try Harder` pass can expand the vent horizon to 15 bays and refine positions to 1/4-inch increments.

Hole drilling, bump-outs, outlet moves, and blocking changes are priced project changes, not permission to violate code. The ordinary search keeps code and structural hard rules on. A checkbox may expose a specific documented code exception for exploration; those results stay marked `approval required` or `noncompliant` until the exception is verified.

The intended vent configuration keeps the 1½-inch dry vent and 2-inch wet-vented drain as distinct parts of the selected topology. Check the wet-vent path and system sizing; do not automatically enlarge every vent run. If an applicable UPC table note still flags a segment, report that rule finding for the selected interpretation.

For the selected UPC profile, 3-inch and smaller horizontal drains require at least 1/4 inch per foot (2.083%). The 1% exception applies only to pipe 4 inches or larger where impracticality is established and the AHJ approves it. Search preferences such as a 2% to 4% band must remain distinct from the code minimum and any approved exception.

Representing route coordinates as ranges may reduce duplicate work. Grid points can guide candidate generation, while exact fitting geometry and rule checks decide whether each concrete route works. If the final unresolved range is narrower than the current resolution, report that limitation.

## Independent evaluation

The search generator and verification code must remain separate. The verifier checks each completed candidate from its geometry and job facts, not from legality flags supplied by the generator. UPC rules, geometry, structural penetrations, and input completeness should return separate findings that a report layer combines.

The confidence gate for moving to higher geometric fidelity is about search coverage within a stated model, not all plumbing code:

- Recover every independently known feasible reference layout in the evaluation set at normal or expanded search resolution.
- Have zero false passes in checker mutation and replay controls. The independent checker must consume the serialized candidate and raw job facts, independently recompute its rules, and import no router geometry or rule-evaluation helpers.
- Add fixture and framing variants through input data, with no fixture-specific routing exception.
- Correctly identify each known strict-infeasible case and its known fix to within 1/4 inch. Keep `strict infeasible`, `feasible with modification`, `approval required`, `unsupported`, `missing inputs`, `budget exhausted`, and `unresolved between ranges` distinct.
- Show refinement convergence: the range solver preserves continuous relationships, the 1/4-inch final candidates are checked concretely, and any result changed by refinement has an explainable limiting region.
- Track topologies and geometric candidates examined, runtime per wall, refinement level, and which independent rules rejected candidates. Seconds-per-wall is a target to measure, not a correctness substitute.

Evaluation cases should include open-basement routing, the tight-wall study, existing joist-shift variants, fixture and vent-bay offsets, multiple joist spacings, and a wall-parallel-to-joists case with blocking. Use known solutions as positive controls and independently checked conflicts as negative controls. Keep the measured bathroom separate from provisional photo estimates.

## First implementation checkpoint

`src/lane3/ranges.ts` represents disjoint feasible intervals, intersects them without filling forbidden gaps, propagates the monotone relation `fall >= slope * distance`, retains that relation for later splits, and partitions unresolved intervals into closed cells no wider than a chosen step. This makes the practical 1/4-inch refinement a cover of remaining ranges rather than a list of isolated sample points. It is not yet integrated with route generation or fitting constraints.

`src/lane3/independent-checker.ts` is a separate implementation with no imports from the router, app geometry, or rule helpers. It combines UPC and geometry findings over serialized points and raw diameters: every drain segment must reach the main without cycles or downstream splits, every vent segment must reach the stack without loops, fixtures need both paths, each drain must meet UPC 708.1, and pipe collisions, framing-solid collisions/clearances, and basic joist/stud hole limits are recomputed. The UPC slope leaf is isolated in `src/lane3/upc/grade-708.ts`; it keeps 1/4 inch per foot on 3-inch pipe and only allows 1/8 inch per foot for 4-inch-plus pipe when impracticality and approval are explicit. Opening geometry comes from raw job input, and the candidate must reference that opening; proposed openings fail by default and require explicit opt-in with a warning. The stud check currently covers diameter only; it does not establish legal bore placement. The checker returns `screened` or `rejected`; it cannot return a complete UPC pass. Trap-arm, UPC fixture-unit sizing, dry/wet vent rules, fitting type/orientation/body, engineered-member charts, cleanouts, and several framing provisions are explicitly unverified.

`src/lane3/bounded-search.ts` is the first executable main-first search kernel. It enumerates topology domains with backbone variables outermost, runs a coarse pass, and subdivides only coarse boxes that could not be proven impossible or produce an accepted witness. It permits pruning only through a caller-supplied whole-range proof and accepts a route only after a caller-supplied checker approves it. It returns `infeasible` only when every domain is covered by sound proofs, `unresolved` when any final-resolution cell remains, and `budget_exhausted` when its box cap is reached. Accepted verification warnings are carried with the route result so a caller can report proposed changes. The synthetic controls connect this kernel to the independent checker: they find and screen a route, prove a restricted 3-inch slope domain impossible, and leave a non-pruned domain unresolved after a failed midpoint candidate. This validates the handoff and status contract, not a complete DWV search.

`src/lane3/topologies.ts` enumerates labeled rooted binary trees for any supplied set of source IDs and one sink ID. It has no fixture-family cases; each tree directs source flow through optional two-inlet junctions toward main or stack. Counts match the complete small-tree sequence through five sources, and a cap returns `budget_exhausted` with the generated candidates instead of claiming completeness. This is the first topology-search input, not a complete DWV model: vent sources are currently explicit source nodes, so vent takeoffs from intermediate wet-vent drain segments still need to be represented and searched.

`src/lane3/centerline-candidate.ts` turns explicit tree edges and point ranges into straight centerline segments. A two-fixture open-basement control searches the main elevation range first, builds drain and vent trees from generic source IDs, and passes the concrete centerlines through the independent checker. A second control shows a coarse main lane colliding with a framing solid, then the refined range search finding a lateral backbone position that clears it. A fixed colliding domain is now proven infeasible by a separate conservative range-pruning check. This is a geometric skeleton only: it does not size branches, place tie stations, or model wye/elbow bodies and take-up, so a `screened` result is not an installation route.

`src/lane3/range-pruning.ts` adds a conservative whole-cell framing proof. It bounds how far each centerline point can move as endpoint coordinates vary across a box, then prunes only if a sampled point remains inside the pipe radius of a framing solid for every point in that box. A declared possible opening suppresses that segment/solid proof. Tests show that fixed colliding domains can now be proven infeasible, while broad domains that may clear the obstacle remain searchable. This proof is one-way: a box it cannot prune is not thereby feasible, and this check does not establish opening legality or fitting clearance.

## Promotion decision

Start with one measured wall and one fixed topology using actual fitting lengths. Then add topology enumeration, held-out variants, and built cases with independently confirmed fixes. Compare classic results as a baseline, not as the definition of truth. After the search meets the coverage gates, review reusable checkers, catalogs, and input schemas from `experiment/rough-discovery`. Port only those pieces whose behavior and limitations are understood. A good candidate-search result alone does not establish UPC compliance; the applicable UPC rule tree and the geometry/structural verifiers need their own coverage evidence. Keep classic available until lane3 passes both research gates and production regression review.
