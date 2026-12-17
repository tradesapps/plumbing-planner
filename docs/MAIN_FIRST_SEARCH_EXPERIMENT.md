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
4. **Refined search:** shrink the increments on the remaining promising ranges toward 1/4 inch, and allow multiple priced changes in the final tier. A 1/4-inch step is the accepted practical decision resolution; ranges preserve the original domains until the final lattice is enumerated, and the final checker verifies each concrete route.

Run these tiers as loops over the same backbone-first search. A strict coarse miss is `not found at this resolution`; it is not strict infeasibility. A claimed minimum change requires the strict domain and cheaper relaxation tiers to have been searched to the declared final resolution. Code exceptions are a separate explicit opt-in tier, never a silent weakening of the UPC profile.

Each candidate range carries its linked constraints: grade couples fall to distance, and paired fittings couple offset to fitting take-up and the pipe length available at both ends. Disjoint legal hole regions remain disjoint. A checker may prune a range only when it proves that no value in that range can satisfy the rule. The final pass evaluates every 1/4-inch lattice point and each allowed interval endpoint that remains unpruned. If every point fails, report `infeasible` at resolution 1/4 inch within the declared candidate model; if the point budget runs out, report `budget_exhausted`.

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

Representing route coordinates as ranges may reduce duplicate work. Coarse boxes that are proven impossible are discarded, while all other boxes are swept at the final point resolution. Because the lattice is finite, an `infeasible` result is scoped to that resolution and the current modeled fitting and rule set.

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

`src/lane3/ranges.ts` represents disjoint feasible intervals, intersects them without filling forbidden gaps, propagates the monotone relation `fall >= slope * distance`, and partitions intervals without filling forbidden gaps. The final search pass evaluates every allowed-range endpoint and each 1/4-inch lattice point between endpoints in every unpruned coarse box. `infeasible` means no route passed at this declared lattice resolution in the current candidate model; it does not rule out a route between grid points or outside the modeled geometry and fittings.

`src/lane3/independent-checker.ts` is a separate implementation with no imports from the router or app geometry. It combines UPC and geometry findings over serialized points and raw diameters: every drain segment must reach the main without cycles or downstream splits, every vent segment must reach the stack without loops, fixtures need both paths, each drain must meet UPC 708.1, and pipe collisions, framing-solid collisions/clearances, and basic joist/stud hole limits are recomputed. For joists, the hole edge must remain at least 2 inches from the top and bottom edges; equivalently, the hole center must be at least `2 inches + hole radius` from either edge. The UPC slope leaf is isolated in `src/lane3/upc/grade-708.ts`; it keeps 1/4 inch per foot on 3-inch pipe and only allows 1/8 inch per foot for 4-inch-plus pipe when impracticality and approval are explicit. Opening geometry comes from raw job input, and the candidate must reference that opening; proposed openings fail by default and require explicit opt-in with a warning. The stud check currently covers diameter only; it does not establish legal bore placement. Trap-arm lengths, fixture-unit sizing, full vent sizing, fitting bodies, engineered-member charts, cleanouts, and several framing provisions remain unverified.

`src/lane3/port-network-checker.ts` is an independent checker prototype over a serialized physical port network. Its current synthetic tests cover selected invariants: port position/orientation, pipe axes, simple drain and air connectivity, dry-vent rise/takeoff geometry, a limited wye/elbow model, the steep-drop representation, and the amber threshold for horizontal drain slopes above 1/2 inch per foot. It identifies a wet-vent candidate topologically only when a water-carrying edge lies on a wet-mode fixture's air route and also carries a different fixture's drainage toward the main. A fixture's own drain arm is not classified as a wet vent. The current topology walk can classify downstream drain edges after a second wye when they remain on that shared air/drain path. This is intentionally conservative while the wet-section endpoint is not modeled: a washer whose drain crosses such a classified edge remains `unsupported` pending the Washington-adopted UPC clause and a more precise tie-in boundary. This classification is a prototype policy, not a code interpretation. Wet-mode cases without a topology-proven shared path remain `needs_review` rather than being promoted to a hard air-connectivity rejection; dry-vent connectivity remains a hard check. The checker has not been validated against the full UPC rule tree, all fitting geometries, complete real networks, or field reference cases. It remains unwired from search and UI; candidate adaptation and broader independent validation are future work. Passing its current checks does not establish code compliance or installation readiness.

`src/lane3/bounded-search.ts` is the first executable main-first search kernel. It enumerates topology domains with backbone variables outermost, runs a coarse pass, and refines only boxes that could not be proven impossible or produce an accepted witness. Each refined box is swept at the configured point resolution; `infeasible` returns that resolution and collected checker/proof reasons only after the sweep completes. At a singleton final-grid point, `materialize()` returning `null` means no route exists at that assignment in the declared candidate model; a coarse-box `null` only triggers the point sweep. Thus `infeasible` means no route at the configured 1/4-inch resolution within that model. The kernel applies main-slope constraints itself through `proveMainSlopeImpossible`, which uses `propagateLowerBound` to check the fall/run relationship. Caller-supplied whole-range proofs can add other conservative prunes. `budget_exhausted` remains distinct from an exhaustive no-route result. Its `unresolvedBoxes` count is a lower bound when the cutoff occurs during the coarse phase, because unvisited coarse boxes may later expand into multiple final points; once the point phase begins, the count is exact. Accepted verification warnings are carried with the route result. These controls validate search behavior at a declared lattice resolution and checker handoff, not a complete DWV search.

`src/lane3/topologies.ts` enumerates labeled rooted binary trees for any supplied set of source IDs and one sink ID. It has no fixture-family cases; each tree directs source flow through optional two-inlet junctions toward main or stack. Counts match the complete small-tree sequence through five sources, and a cap returns `budget_exhausted` with the generated candidates instead of claiming completeness. This is the first topology-search input, not a complete DWV model: vent sources are currently explicit source nodes, so vent takeoffs from intermediate wet-vent drain segments still need to be represented and searched.

`src/lane3/centerline-candidate.ts` turns explicit tree edges and point ranges into straight centerline segments. A two-fixture open-basement control searches the main elevation range first, builds drain and vent trees from generic source IDs, and passes the concrete centerlines through the independent checker. A second control shows a coarse main lane colliding with a framing solid, then the refined range search finding a lateral backbone position that clears it. A fixed colliding domain is now proven infeasible by a separate conservative range-pruning check. This is a geometric skeleton only: it does not size branches, place tie stations, or model wye/elbow bodies and take-up, so a `screened` result is not an installation route.

`src/lane3/range-pruning.ts` adds a conservative whole-cell framing proof. It bounds how far each centerline point can move as endpoint coordinates vary across a box, then prunes only if a sampled point remains inside the pipe radius of a framing solid for every point in that box. A declared possible opening suppresses that segment/solid proof. Tests show that fixed colliding domains can now be proven infeasible, while broad domains that may clear the obstacle remain searchable. This proof is one-way: a box it cannot prune is not thereby feasible, and this check does not establish opening legality or fitting clearance.

## Checkpoint for hands-on review

PR #7 follow-up adds a three-fixture topology scenario: a lavatory and water closet share an upstream wet segment, while a shower joins through a second wye downstream. The checker reports `needs_review` with no violations; it records both the upstream segment and the downstream drain edge as potential shared air/drain paths, but does not claim the shower's own vent topology is resolved. A washer whose drain traverses the modeled downstream edge is therefore conservatively `unsupported`. This is an explicit consequence of the current graph rule, not a UPC conclusion. These are newly built control scenarios, not reconstructions of the photographed bathroom. The dry-vent elbow-chain scenario uses directed, connected port geometry and asserts its overall checker status; it does not model fitting bodies or center-to-end take-up. A separate directly joined drain-elbow case covers flow continuity with no pipe between fittings. The centerline builder also merges coincident drain/vent edges into one physical candidate segment. **The shared-segment search's verification oracle is `independent-checker.checkCandidate`; it is not `port-network-checker.checkPortNetwork`.** A blocked shared-candidate search returns `infeasible` only after the quarter-inch sweep, and the point-budget cutoff returns `budget_exhausted`. This remains a centerline candidate, not a port network or fitting-aware layout. These are synthetic graph controls, not a measured wall or full UPC evaluation.

The current shared-segment search accepts hand-authored `CenterlineNetwork` candidates, not the saved `JobInput` schema. It cannot yet load `tests/fixtures/thomas-bathroom-2026-12-08.json` or produce meaningful feasible/infeasible/budget outcomes for its ±30% and ±50% variants. Do not treat synthetic search controls as those project results. An official Washington code-source check for the washer-on-wet-vent clause was attempted for this checkpoint but could not connect through the environment proxy; the rule stays unsupported.

Run the focused review suite from the repository root:

```sh
npm test -- --run tests/lane3-port-network-checker.test.ts tests/lane3-bounded-search.test.ts tests/lane3-centerline-candidate.test.ts tests/lane3-topologies.test.ts
npx tsc -p tsconfig.json --noEmit
```

Useful points to inspect are the second-wye connectivity, the physically valid multi-elbow air chain, the shared-edge merge and its size/direction guards, and the quarter-inch boundary enumeration. Washer wet-vent eligibility remains `unsupported` until the adopted Washington clause is verified; that lookup is still an explicit gate for phase 2.

## Remaining phases

Lane3 stays unwired from the UI while these research phases proceed:

1. **Washer wet-vent code citation.** Identify the UPC edition adopted by the Washington jurisdiction for this project and quote the exact clause that governs whether a clothes washer may discharge into a wet-vented section. Keep the rule unsupported until that edition and interpretation are established.
2. **Shared-segment topology search.** Search topologies where fixture drains and vents can share qualifying wet-vent segments, rather than enumerating separate drain and vent trees only.
3. **Fittings, pruning, and priced modifications.** Add measured fitting bodies and take-up; allow roll angles at any value with 45 degrees preferred and a small cost for shallow rolls. Prune partial assignments so a doomed backbone is cut early, and feed branch failures back to the backbone search. Search priced, explicitly flagged changes (trim blocking, bump-out, enlarge an existing hole, move an outlet); find each smallest effective amount in 1/4-inch increments; rank by cost; try combinations only when no single change works. Offer new joist bores as amber only after no solution without new drilling is found.
4. **Measured wall evaluation.** Run the complete search against Thomas's measured wall only after the shared wet-vent topology, applicable code citation, fitting geometry, and checker coverage are in place.

## Promotion decision

Build and verify the generic port network, wet-vent topology, rule groups, and fitting-aware search on synthetic and held-out cases before applying it to the measured wall. Compare classic results as a baseline, not as the definition of truth. After the search meets the coverage gates, review reusable checkers, catalogs, and input schemas from `experiment/rough-discovery`. Port only those pieces whose behavior and limitations are understood. A good candidate-search result alone does not establish UPC compliance; the applicable UPC rule tree and the geometry/structural verifiers need their own coverage evidence. Keep classic available until lane3 passes both research gates and production regression review.
