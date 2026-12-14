# Generic topology search, first increment

This increment follows the whole-wall result in [WALL.md](WALL.md). It answers one narrow question: can the planner enumerate drain and vent connection trees from fixture records without a `shared` or `separate` family switch? It does **not** route those trees through the measured wall or certify that a no-route result is infeasible.

## What changed

`topology.py` accepts a list of fixture IDs and properties, a main, a stack, framing facts and optional wet-vent hosts. It enumerates each acyclic drain parent tree to the main, then each air parent tree to the stack. A toilet can select an explicitly allowed wet-vent host. The optional pins name exact drain or vent parents. The geometry and tie locations are not encoded in this enumerator. The same code handles two, three or four fixture records.

`topology_check.py` is a separate graph-only replay. It does not import the enumerator or its tree helpers. It checks that every fixture reaches the main and stack, and that a wet tie names an allowed host. This is a topology check. It does not check pipe dimensions, legal vent openings, trap arms, grades, fitting bodies, clearances or structure.

The test input supplies two, three and four fixture examples. For the two and three fixture cases, the enumerator returns 9 and 320 combined drain/air topologies. The four fixture case returns 18,750 because its allowed wet-vent link adds another valid air-parent choice. All topologies passed the independent graph replay.

| Fixture count | Topologies checked | Runtime |
|---:|---:|---:|
| 2 | 9 | 0.0001 seconds |
| 3 | 320 | 0.0044 seconds |
| 4 | 18,750 | 0.236 seconds |

These are labeled graph arrangements, not distinct physical routes. Counts depend on allowed wet-host options. A small search budget returns `budget exhausted`, never `infeasible`.

## Reconciliation with Grok

| Proposal | Decision for this step |
|---|---|
| Generic fixtures and no fixed families | Implemented for topological possibilities. Fixture shape, size, position and allowed wet hosts are input records. |
| Enumerate topology before coordinates | Implemented at graph level. Spatial generation remains the next major step. |
| Use measured catalog fittings | Required for any spatial candidate. The existing wall study approximates centerline envelopes and uses some trial values, so it cannot satisfy this yet. |
| 1/4 in/ft on UPC horizontal drain | Accepted. The recent isolated app patch uses 1/4 in/ft and identifies the 4-inch exception's approval condition. The geometry study must use that same hard rule. |
| Price 1/4 to 1/2 in/ft as amber and classify steeper than 45 degrees as a drop | Preferences are not code minimums. Model these as visible costs and route classes after verifying the applicable local profile. |
| Wet vent the toilet and model dry vents above the drain centerline | Add explicit service and vent relationships to the model. The photos establish the 2-inch drain and 1½-inch dry vent, but not every toilet wet-tie coordinate. |
| Existing holes, square passes and structural limits | Keep the no-new-hole pin. Use member-specific structural rules. Do not assume the same 1/3 limit applies to every engineered joist. |
| Moves for blocking, holes and outlets | Represent as named proposals with quantities and costs. They remain unaccepted until pinned by the designer. |
| Exhaustive and independently checked | Topologies are bounded and reported honestly. No geometric infeasibility certificate exists yet. The graph checker is independent but not the full spatial verifier. |
| Pins and alternatives | Drain and air-parent pins work in this increment. Segment pins, crossing order, exclusions and installed geometry need stable spatial IDs. |

## What the earlier fourteen misses mean

No result in the 48-case variant report can yet be reclassified as physically infeasible. The previous search sampled one topology family, tied to a selected routing strategy, finite offsets and a bounded search. It reported fit or no layout in the search, not proof of infeasibility. This topology generator does not solve their geometry. Therefore **0 of the earlier 14 misses are proven infeasible and 14 remain unresolved**. That is the honest result until each input is replayed by a complete spatial search with a measured model.

## Spatial bridge

`spatial_search.py` now passes the generated 3-fixture topology list into the two existing wall geometry classes. It maps 2 shared-drop trees and 1 separate-drop tree, each with two allowed vent-tree choices. It independently replays each geometric witness and compares the toilet air path with the pinned generic vent topology.

The separate-drop trial produces a connected geometry whose toilet air path follows the lavatory branch, matching the selected topology. It remains rejected by the modeled stud-bore allowance. The shared-drop trial connects geometrically, but the geometry routes the toilet air through its own dry return. That does not implement the pinned wet vent through the lavatory, so the bridge marks it as a topology mismatch. Its existing entry, low-offset and bore failures remain diagnostic only. This exposes an architectural gap in the earlier wall model.

The bridge recognizes two wall outlets and these two relationships only. It does not spatially try 100 other drain trees, trees with a fixture tied into another fixture's drain in an unsupported order, or the remaining vent trees. Those are classified as unsupported by this geometry model, not infeasible. It does not enumerate all small offsets or return every layout. The result is one witness per mapped class, subject to the existing pair and replay budgets.

## Next useful increment

Generalize candidate generation to accept an arbitrary fixture list and a serialized topology. For each tree, place catalog fitting envelopes from the actual part tables, generate continuous branch rolls, and check the whole connected layout. Enumerate within explicit coordinate and fitting bounds. Return all distinct verified layouts or a budget cutoff. Only claim a topology infeasible when interval bounds or an exhaustive, independently replayed search account for every allowed move. Then rerun the 48 variants and separate proven conflicts from missed samples.
