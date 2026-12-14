# Generic topologies through the wall search

The graph-to-geometry adapter in [spatial_search.py](spatial_search.py) tries the topologies from the generic fixture input against the existing wall-and-floor geometry search. It returns one geometry witness per mapped family. It does not exhaust every geometric route.

## Result

The generic graph step produced 320 drain-and-air topologies for the washer, lavatory and toilet. The spatial bridge could map six of them into the two wall geometries already implemented. The other 314 were classified by their first mismatch.

| Class | Graph choices | Geometric result | Independent replay | Strict result |
|---|---:|---|---|---|
| Separate drops | 2 vent trees | Connected at ties 26″ and 38″; no crossover | Connected, WC air path uses the lavatory branch | Rejected for the 2″ stud bore, estimated 2.501″ against the assumed 2.100″ limit |
| Shared drop | 4 vent trees | Connected at ties 26″ and 32″; dry vent crosses above drain | Connected geometrically | **Does not match the pinned topology.** The WC air path uses the separate dry return instead of the lavatory wet-vent path. The witness also fails entry, low vent and stud-bore checks. |

This caught a real modeling gap. The prior shared-drop solution drew a pipe that connected all the modeled nodes, but its WC air path did not match the wet-vent connection supplied to the generic topology search. The bridge now reports that mismatch, so it cannot count as a realization of that topology.

The remaining 314 graphs break down as follows.

- 160 do not tie the toilet directly to the modeled main.
- 100 require a wall drainage relationship beyond the two implemented classes.
- 48 use a different toilet vent tie.
- 6 have unsupported lavatory or washer vent parents.

Each category is a geometry-model scope limit. None of these graphs is proven spatially infeasible.

## Bounds and limits

The spatial search keeps the existing bounds from `wall.py`: five trial tie stations, sampled rolled approaches and offsets, free wall penetrations, and one fixed main and board. It stops after its current candidate or replay limits. It returns the first connected geometric witness for a family, then checks it independently. It does not return every distinct route or a proof of infeasibility. The fitting bodies are still approximated and the field heights are still estimates.

The 2″ shared drain and 1½″ dry vent are confirmed observations. The model's toilet vent relationship through the lavatory and both wall drain outlets are explicit inputs for this bridge. Its route conflict shows that the wall search still needs to model the wet-vent tee on the common drop before the topology can be verified geometrically.

Run `cd rough && python -m unittest` for all 52 Python checks. Run `python spatial_search.py` to regenerate `spatial-results.json`.
