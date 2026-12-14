# Can a rules-based planner solve the built wall?

**Design checkpoint · 13 December 2026 · application baseline `1963cc8` · original checkpoint through `fcdd3c5`**

**Follow-up.** The owner confirmed a shared washer and lavatory drop. The [whole-wall study](WALL.md) recovers the crossover without pinning the order or tie stations. The connected examples still fail the provisional screens. The roadmap below records the earlier checkpoint.

**Continue the experiment and keep both existing routers.** The search can place several graded lines in one bay and recover cases by changing upstream decisions. We have yet to demonstrate a complete route through the photographed wall that passes strict checks. The next milestone is one complete, independently checked wall, first with a small number of guiding constraints, then without them.

The software in this branch is a research harness. It preserves the saved bathroom, application and current tests. It does not ship `?router=lane2`. This document reconciles the owner-supplied Grok plan and pinning discussion with the code on main and the experiments. The original unpublished specification file and first prototype commit `0ce4ba0` were unavailable in this checkout.

## Three decisions for the next run

| Grok’s question | Proposed working decision | What remains open |
|---|---|---|
| Existing holes leave less than ¼″ per foot | Reject in strict mode for this job. Show the shortfall in a separate diagnostic result. | Verify the applicable profile and measured holes. Never let the score erase a failed requirement. |
| Is the 3″ main 6′ or 8′ out? | Preserve the 6′ saved reference. Use 8′ provisionally for the field study, with the 2×4 fixed. Store pipe and blocking stations independently. | Measure depth from the joist tops at a known station. A photo cannot determine this. |
| Is wet venting fixed or searched? | Support both. Pin eligibility and one connection arrangement to isolate geometry, then release the arrangement and search eligible wet and dry configurations. | Establish which fixtures discharge on each segment. The identified 1½″ line is a dry vent. |

## Where the existing code struggles

The installed bathroom is useful evidence that a physical arrangement exists. The December 8 save approximates the installation. A failure can mean an inaccurate measurement, a missed arrangement, a geometric contradiction or a rule interpretation. Each needs a different response.

### A low problem count can conceal a bad run

We rebuilt the [saved job](../tests/fixtures/thomas-bathroom-2026-12-08.json) with both routers. These are three different measurements from [the baseline script](../scripts/rough-baseline.mts).

| Router | Normal UI failures + deviations | Reclassify deviations on same route | Rebuild with strict mode enabled |
|---|---:|---:|---:|
| Classic | 1 + 2 | 3 failures | 5 failures |
| Lane | 0 + 6 | 6 failures | 6 failures |

The earlier comparison reported 3 and 6 strict failures. That matches rescoring the existing lists. Rebuilding classic under strict settings also reports a missing toilet vent and an 84.3″ trap-to-vent distance against a 72″ limit. The separate graph report uses a different counting method. On normal inputs it gives classic 5 red and 8 amber, lane 0 red and 13 amber.

Running the existing graph check on the saved job plus 20 seeded variants gave lane 21/21 with all four fixtures connected and 16/21 with zero reds. The five remaining cases flag a joist bore (v3), a combination of framing, bore and fitting problems (v7), clashes (v11 and v17) and framing (v15). Classic connected fewer than four fixtures in every case, so the check exits unsuccessfully. These regression checks answer different questions from the 48-case spatial study below.

* [The saved-job regression](../tests/bathroom-2026-12-08.test.ts) expects the shower refusal at the 22.5° entry limit. It preserves known behavior. Give the redesign its own success criteria.
* Lane emits a flat 12.3″ segment. [The slope check](../src/rules.ts) can downgrade a failure on a run following existing holes to a deviation when the supplied slope figures are at least −0.02 in/ft. [The UI](../src/problems.ts) promotes deviations in strict mode. Count physical margins and incomplete connections even when the UI reports zero failures.
* For a **straight** 2.375″ OD pipe through three level 2.50″ holes over 32″, only 0.125″ of vertical play is available. At ¼″/ft the fall is 0.667″. The shortfall is at least 0.542″ before tolerances. This rules out that particular path with the saved dimensions. The actual shower drains elsewhere. Keep its vent in the wall benchmark.
* Removing the shower entirely in the earlier investigation exposed toilet vent issues in both routers and a lane lavatory failure and overlap. Dropping the fixture hid a boundary condition. The standalone study now represents a separate shower vent port.

**Changing costs did not produce alternatives in this run.** The [weight check](../src/dwv/weights.ts) compared 21 jobs × two routers × four perturbed cost sets against their respective baselines. None of the 168 comparisons changed the route signature at 0.1″ resolution or flipped a rule between red and clear. Existing off-axis problems persisted. This is evidence for searching distinct connections, bays and entrances explicitly. It does not prove that every persisting failure is unavoidable.

### Code findings and design consequences

| Current mechanism | Consequence and proposed change |
|---|---|
| [Lane router](../src/lane/router.ts) ranks fixtures, retries for up to six rounds and has dedicated strategies such as `wetVentPlan`, `washerStub` and the lavatory-only `wallArmTie`. | A usable local tie can occupy the space another service needs. Search the host, shared drop, order and crossing together. Keep fixture eligibility and trap requirements as input data. |
| `gradeRollApproach` and other adjustments follow path selection. [Orientation](../src/dwv/orient.ts) snaps the elevation of a branch to a step named `rollDeg`. | A wye's included angle, rotation about its host, branch elevation and adjoining elbow angle are different quantities. Solve the seated fittings and available fall while generating each move. Backtrack when a leg is too short. |
| [DWV graph](../src/dwv/graph.ts) and [rules](../src/dwv/rules.ts) check both routers. They reuse analysis and existing rule functions. | Retain the graph, selectable tree, rule identifiers, hole records and explanations. Add an independent verifier using final coordinates and declared relationships. Distinguish drain flow, vent reachability and wet-path eligibility. A single tree view can hide those distinctions. |
| [Seeded variants](../src/dwv/variants.ts) move grids and outlets in `repairFraming` and align the main with the toilet. | Useful tests of routable jobs. Also run unchanged, deliberately difficult inputs. Report any proposed repair separately. A centered wall-mounted outlet or an installed pipe must remain fixed. |

## Grok’s plan and the revised decisions

Grok proposed publishing the specification first, building a legal-move generator behind `?router=lane2`, validating it independently, then adding pinning and alternatives. We kept those goals and moved the spatial experiment ahead of production implementation. A generator can know every legal turn and still miss the arrangement.

| Original direction | Reconciled design |
|---|---|
| Keep `lane` during development and retire classic once the replacement passes. | Preserve both baselines and the save. Publish the original spec when available alongside this addendum. Compare all routers before any retirement. |
| Existing holes only, initially square and straight. Keep the toilet in the main bay, drop the washer through the plate, merge vents early. | Keep no new joist holes as a hard project constraint. Prefer short vent routes and fewer penetrations for large pipes. Let the search discover the bay, drop and merge unless the designer pins them. Test high and low holes. Either can leave insufficient room for fittings. |
| Target 2–4% drain and trap-arm slope, penalize steeper runs in amber and classify drops past 45° as vertical. | For this benchmark enforce ¼″ per foot, exactly 1/48 or 2.0833%. A 2% floor would admit too little fall. Verify maximum slope, trap-arm fall and vertical classification by profile. A deficient grade belongs in a diagnostic report. |
| Downstream wyes at 30°, 45° preferred, 60° or 90°, preceded by an elbow as needed. Move the tie downstream for a high hole. | Try preferred rotations first, then search the feasible continuous interval. Even a 0.1° change matters here. A downstream tie must still clear all intervening fittings and framing. Test the actual opening relative to the main centerline with measured fittings. A nominal roll alone cannot settle that question. |
| One connected system. Validate slope, trap arms and vent rise from code tables. | Require directed drainage to an outlet and air paths to a vent terminal, including permitted wet paths. Check the adopted provisions and exceptions independently, including the proposed references to UPC 708.1, 1002.2 and 1002.4. Verify vent-rise and takeoff provisions separately before assigning a rule to a section. |
| Vary weights and relax rules individually to find alternatives. | Vary costs for preferences. Never permit physical overlap. Keep code and structural violations visibly separate from strict candidates. Test one requested change at a time and report its consequences. |

## What we tried and what changed

**1. Test whether different connections alone rescue the existing router.** The [classic search probe](../scripts/network-search.mts) compares the saved inputs with both partitions of the two wall outlets and 13 lateral main positions from −6″ to +6″ at each of three joist offsets. The 78 alternatives had no zero-failure result. With −1″, unchanged and +1″ framing, the respective failure counts went from 1, 1, 5 to best counts of 1, 1, 2. Changing the main position was a sensitivity test. It did not move the saved main.

**2. Give a separate search room to rearrange pipes.** The original demonstration reported 3 of 6 grids plus a mirror with an arrangement supplied. Both one-inch shifts failed. The [reconstructed search](search.py) enumerated drop sharing, trunk positions, tie order and a dry return or wet-path hypothesis. Five grids produced rough fits, including both one-inch shifts. With 19.2″ spacing at offset −5″, a joist intrudes on the fixed main. The mirror preserved counts and scores. Models and sampling differ, so this is evidence of possibility rather than a controlled two-case gain. This early search lacked fitting envelopes and wet-path eligibility checks.

**3. Calibrate height and solve the fittings.** The save puts the main 72″ out at 5.25″ depth with no blocking. Extending that same graded line to 96″ gives 5.75″ depth. Merely changing the label cannot create clearance. The trial uses **5.70″ depth at 96″**, a flat fixed 2×4 and a ¼″ preferred buffer. That leaves 0.263″ to the board, only 0.013″ beyond the buffer. Measure the actual station and depth together.

In the [two-drain trial](ROLL.md), a 45° wye rolled 31.4° on the graded host gives about 22.52° elevation. With the provisional 22.5° entry minimum on both branches, 30° fails entry and 33° exceeds headroom with the default envelope. A shorter street elbow and a lane change permit a narrow fit. The chosen route's depth window is 5.6664–5.7132″. A smaller envelope changes the 33° outcome. The [early rejection test](LIMITS.md) reduced full coordinate checks from 62,088 to 1,872, preserving the same 1,248 surviving tuples and winner. This is the kind of pruning worth transferring.

**4. Force variations with the same inputs for each strategy.** We changed the upper vent pickup, then allowed extra offsets independently on both feeds. The [48 development cases](VARIANTS.md) and [connection controls](CONNECTIONS.md) give the following counts.

| Variation | Cases | Leftmost pickup | Select pickup | More offsets |
|---|---:|---:|---:|---:|
| Joists, −4″ to +4″ at both 16″ and 19.2″ | 18 | 9 | 15 | 15 |
| Studs ±1″ and ±2″ | 4 | 0 | 0 | 2 |
| Washer and lavatory ±2″ and ±4″ | 8 | 6 | 6 | 6 |
| Toilet depth and within-bay lateral position | 8 | 5 | 5 | 5 |
| Stack and shower vent in other bays | 6 | 4 | 4 | 5 |
| Toilet across a joist | 2 | 0 | 0 | 0 |
| Combined changes | 2 | 1 | 1 | 1 |
| **Total** | **48** | **25** | **31** | **34** |

Six gains came from moving the header pickup. Two more came from shifting the studs −1″ and −2″ and allowing a second offset. Moving the shower vent −16″ accounts for the last gain. The solver found alternate mergers for all 34 but those mergers did not cause the gains. Only the 18-case joist subset is balanced by spacing.

**33/48 use the saved bend options.** The 34th uses a disabled 22.5° bend for a +2″ toilet move. The benchmark already assumes lavatory X = 66″, two inches off the saved center. X = 64″ hits a modeled stud. A proposed −1.75″ move may be considered for a flexible vanity only. The remaining 14 misses comprise five wall-port conflicts, three main/joist conflicts, three short lateral toilet moves, two adjacent bays and one blocked shower vent. A 3.5″ barrel exceeds the 3.083″ bore screen on the assumed 9.25″ joist. No drilling is authorized.

**5. Test the photographed crossover.** The earlier two-drain search screened out shared arrangements before generation. Equal-height arms and a straight dry riser were too restrictive. The owner confirmed a 2″ drain below a 1½″ dry vent, distinct from the toilet wet-vent question. The [underfloor trial](CROSSING.md) supplies the crossing order and wye stations, then finds penetration positions and graded offsets. Turned sweeps, paired 45s and paired 22.5s work under optimistic dimensions. Four separate ±1″ framing shifts also admit candidates with free wall holes.

The turned-sweep candidate leaves 0.042″ between padded lines and 0.027″ at the floor. The drain rolls 0.5° and the vent 34°, producing about 1.20° and 24.21° of entry elevation respectively. Both would fall below the current application's respective drain and dry-vent checks. The entrant roles need verification against the applicable rules. At 0.25″ uniform radial allowance the stack is already 0.1375″ too tall before rolling. The optimistic trial uses 0.156″. The assumed 4″ downstream main jog leaves as little as 0.010″. **No crossover counts as another whole-wall pass.**

## How people and agents would use the same model

Grok’s **pin and find alternatives** idea is the bridge to an agent-accessible building model. The designer supplies field facts and decides which trade-offs are acceptable. An agent inspects the model, proposes constraints, compares strategies and asks about missing facts. The deterministic solver owns geometry. A separate checker owns the verdict. No live agent integration is included here.

1. **Inspect.** Give each run, fitting, opening, port and relationship a stable identity across revisions. Synchronize the selected tree node with the 3D view in both directions. Expose the same graph, coordinate frame, material, clearances, slope budgets and rule evidence to agents. Extend the current [ExplainRequest](../src/types.ts) and graph hits with provenance and explicit uncertainty.
2. **Constrain.** Accept exact geometry, required connections, a bay, an existing hole, approach direction, above/below order, shared topology, exclusions and completed work. Validate each pin on entry. Preserve installed runs. A relationship such as “drain below vent” leaves the coordinates free.
3. **Search and compare.** Work on a versioned copy. Pin the toilet tie and the 2×4, prohibit new bores, then compare a shared drop, independent drops and a different vent merge. Group by topology, order, penetrations and cavity, with smaller shifts inside the group. Show clearance, fall, fitting count, new openings, uncertainty and strict versus diagnostic status. Varying cost weights alone need not change the underlying design.
4. **Explain a conflict.** Return the blocking constraints, affected objects and measured shortfall. Verify a suggested change with another solve. For the centered lavatory, show the stud conflict and ask whether the outlet can move. Suppress the move on a wall mount. A framing change always needs its own decision.
5. **Accept or undo.** After review, commit a named revision with the pins, input changes and validation record. Recheck the whole system after partial rerouting. Keep the prior revision available for undo.

A proposed service contract is shown below. Start with an empty pin list. Support the same operations through the UI and a machine-readable interface.

```text
solve(modelRevision, geometry, ports, requiredConnections, existingWork,
      pins, exclusions, ruleProfile, preferences, searchBudget)
  → candidates, validationResults, costs, rejectedCandidates,
    conflictingConstraints, missingMeasurements, decisionHistory
```

Measure **autonomous** and **guided** success separately. First withhold the observed route and ask for a feasible network. Then allow a few general pins and count how many are needed. An agent that can guide a designer to a verified solution is useful even when the first automatic plan fails. Later, accepted choices may inform preference ranking without changing mandatory rules.

## Roadmap and next decision

| Phase | Evidence today | Exit test still owed |
|---|---|---|
| 0 · Ground truth | Saved baseline, photos, pipe roles and approximate geometry recorded. | Create a second measured job. Record uncertainty for every missing dimension. Keep the original untouched. |
| 1 · Spatial discovery | Partial. Coherent routes inside selected families and a guided local crossing. | Solve one continuous wall and floor model with staggered arms, the external shower vent, eligible wet or dry paths and fixed framing. Withhold the photographed crossing order and tie stations. |
| 2 · Generate legal moves | Partial. Graded leads, true wye rotation, minimum offsets and early rejection. | Carry fitting and penetration constraints through every move. On failure reconsider the entire connection choice without patching the output. |
| 3 · Independent validation | Partial. Geometry replay and negative tests catch bad angles, disconnects, short legs and clashes. Some helpers and assumptions are shared. | A separate implementation must check the emitted geometry, profile and specified openings without importing router calculations. Include invalid fixtures for slope, venting, loading and bores. |
| 4 · Generalization | Development cases used to improve the solver. | Freeze unseen, evenly split 16″ and 19.2″ cases, including mirrors, shifted holes, blocking, awkward fixtures and deliberately impossible jobs. Report each miss and every changed input. |
| 5 · Fidelity and alternatives | Takeoffs proved important earlier than expected. | Verify measured fitting bodies, sockets, assembly access and construction tolerances. Then add quantities, partial rerouting and interactive pinning. |

**Next experiment.** Measure the two hole centers from one joist face, main depth at a known station, blocking orientation, both wall arm elevations and offsets, and wye and hub dimensions. Resolve which fixtures actually share the 2″ drain. Prioritize measurements that distinguish the two-drain hypothesis from the crossing. Model both with the same ports and constraints. Put connection search ahead of spatial search, then realize fittings and validate. Let failure at any step reopen the earlier decisions.

The go/no-go test is a connected route with a documented air path for every required fixture, no unintended intersections, no unauthorized holes or changes, verified grades and adequate fitting space. Compare it with the installed design from plan and section. A miss should distinguish a proven geometric bound from exhausted sampling and missing information. Do not advance to replacing a router based on pass counts alone.

Work in small reviewable phases. After two unsuccessful corrections, reassess the model and record the blocker. Keep rejected examples, counts, runtime and approximate phase cost when available. Caption each review image with job, router revision, framing spacing and validation status. Preserve the failure cases and strict settings between runs.

## Reproduce the checkpoint

From the repository root, install the locked Node dependencies with `npm ci` if needed. Python 3.10+ runs the geometry trials. Matplotlib is optional for the drawings.

```sh
npx vite-node scripts/rough-baseline.mts
npx vite-node scripts/network-search.mts
npm test
npm run check -- --dump
npm run check -- --weights
cd rough
python -m unittest
python search.py
python blocking.py
python rolled.py
python benchmark_limits.py
python wet_sweep.py
python variants.py
python compare_connections.py
python photo_study.py
python -m unittest
python draw_crossing.py
```

The two Node probes print JSON lines. The existing check and weight commands exercise both production routers on the seeded jobs. They are separate from the 48-case experiment. In the rough directory inspect `variants.json`, `connections.csv` and `crossing.json`. Test once without the generated baseline and again with it. This checkpoint fixes a clean-checkout replay failure caused by comparing Python tuples to JSON arrays. Generated output and field photographs stay outside version control.

**Build note.** On the unchanged application, `npm run build` typechecks but Vite's default browser target rejects the top-level fixture-loading awaits in [main.ts](../src/main.ts). `npm run build -- --target es2022` succeeds. Resolve the browser compatibility decision separately.
