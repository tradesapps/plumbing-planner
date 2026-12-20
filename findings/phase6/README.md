# Phase 6 measured bathroom rejection diagnostic

Bounded diagnostic on `experiment/lane3-phase6` (head recorded in `rejected-candidates.json`), using `maxBoxes=1000` per outlet variant. The result is `budget_exhausted`: 3,000 boxes examined, 2,538 ranges pruned, 1,208 final-stage candidates materialized and all 1,208 rejected. The diagnostic also observed 1,532 checker invocations across all stages; those earlier-stage retries are kept separate from the 1,208 final-stage rejection counts below.

Each candidate is counted once per rule, even when multiple objects trigger that rule. Among the 1,208 final-stage candidates: wye branch angle 1,208; pipe clearance 1,208; fitting clearance 1,208; framing collision 1,208; framing clearance 960; wet-vent eligibility 1,046; unsupported rule 878. All 1,208 are direct/parallel wye approaches without an intermediate branch elbow. These are diagnostic rejections, not an infeasibility proof.

The five drawn candidates are selected from those final-stage networks to include the requested examples. Candidate 1325 has the fewest distinct findings among candidates that show all three: shower branch crossing joists 4–6, a toilet wye-angle rejection, and collisions between the two wall-outlet drops. Each pair of images uses the same candidate ID.

- Candidate 1325 top view: shower crosses joists 4–6; wye-angle and wall-drop collision findings are marked.
- Candidate 1325 side view: hole-2’s legal centerline range, fixed-main grade shortfall, and candidate crossing are marked.
- Candidate 1299 top view: shower crosses joists 4–6; wye-angle and wall-drop collision findings are marked.
- Candidate 1299 side view: hole-2’s legal centerline range, fixed-main grade shortfall, and candidate crossing are marked.
- Candidate 1316 top view: shower crosses joists 4–6; wye-angle and wall-drop collision findings are marked.
- Candidate 1316 side view: hole-2’s legal centerline range, fixed-main grade shortfall, and candidate crossing are marked.
- Candidate 1330 top view: shower crosses joists 4–6 and a wye-angle finding is marked.
- Candidate 1330 side view: hole-2’s legal centerline range, fixed-main grade shortfall, and candidate crossing are marked.
- Candidate 664 top view: shower crosses joists 4–6; wye-angle and wall-drop collision findings are marked.
- Candidate 664 side view: hole-2’s legal centerline range, fixed-main grade shortfall, and candidate crossing are marked.

This diagnostic preserves the five selected rejected networks and their complete checker findings in `rejected-candidates.json`. No accepted measured route was found by this bounded run, so the existing acceptance test remains a failure until a checker-accepted route is generated.
