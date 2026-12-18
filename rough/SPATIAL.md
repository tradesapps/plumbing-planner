# Generic topologies through the wall search

The graph-to-geometry adapter in [spatial_search.py](spatial_search.py) tries the generic fixture trees against the existing wall-and-floor geometry search. It returns the first connected witness for each mapped family, then replays that geometry with the independent checker. It does not exhaust every geometric route.

## Result

The generic graph step produced 320 drain-and-air topologies for the washer, lavatory and toilet. The spatial bridge maps six into the two wall geometries currently implemented. The remaining 314 were classified by their first mismatch.

| Class | Graph choices | Geometric result | Independent replay | Strict result |
|---|---:|---|---|---|
| Separate drops | 2 vent trees | Connected at ties 26″ and 38″; no crossover | Connected; WC air path uses the lavatory branch | Rejected for the 2″ stud bore, estimated 2.501″ against the assumed 2.100″ limit. Pipe clearance is 0.195″ and pipe-to-floor clearance is 0.125″; both are amber warnings. |
| Shared drop | 4 vent trees | Connected at ties 26″ and 32″; dry vent crosses above drain | Connected geometrically | **Does not match the pinned topology.** WC air path uses a separate dry return instead of the lavatory wet-vent path. Entry, low vent offset and stud-bore checks also fail. Pipe clearance is 0.005″ and pipe-to-floor clearance is 0.094″; both are amber warnings. |

Clearances below 0.25″ are reported in a separate `warnings` list and do not by themselves change the checker’s status. Physical pipe collisions remain hard failures. The separate witness still has a stud-bore conflict; amber clearance is not a pass.

This caught a modeling gap. The prior shared-drop solution drew a connected network, but its WC air path did not match the wet-vent connection supplied to the generic topology search. The bridge reports that mismatch, so it cannot count as a realization of that topology.

The remaining 314 graphs break down as follows:

- 160 do not tie the toilet directly to the modeled main.
- 100 require a wall drainage relationship beyond the two implemented classes.
- 48 use a different toilet vent tie.
- 3 require a lavatory vent arrangement beyond the modeled stack tie.
- 3 require a washer vent arrangement beyond the modeled stack or lavatory-vent tie.

Each category is a geometry-model scope limit. None of these graphs is proven spatially infeasible.

## Search bounds and limits

Wall approaches scan a uniform 0.5° roll grid from 0.5° through 89.5°; this is a bounded sample, not a continuous-angle proof. Candidate line pairs are visited in increasing combined rank so both approaches advance together, rather than exhausting one candidate prefix first. The run is still capped at 400 replays and 220,000 candidate pairs per family. The latest separate run considered 4,151 pairs in 0.13 seconds; the shared run considered 182,596 pairs in 7.21 seconds. These timings are for this machine and input only.

The search uses five trial tie stations, free wall penetrations, and one fixed main and board. It returns the first connected geometric witness per family, not every route. Its cutoffs and supported topology classes prevent a proof of global infeasibility. Fitting bodies are approximated, field heights are estimates, and the wall model still does not realize the pinned toilet wet-vent relationship for the shared-drop topology.

The 2″ shared drain and 1½″ dry vent are confirmed observations. The toilet wet-vent tie through the lavatory and the wall outlet positions are inputs to this experiment. The shared-route conflict indicates that the wall search needs a lavatory wet-vent junction on the common drop before that topology can be validated geometrically.

Run `cd rough && python -m unittest` for the Python checks. Run `cd rough && python spatial_search.py` to regenerate `spatial-results.json`.
