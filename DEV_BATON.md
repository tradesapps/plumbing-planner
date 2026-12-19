# DEV_BATON: Lane3 handoff

This branch is a small coordination checkpoint for passing the next implementation task between Codex and Grok. It does not replace the active implementation PR. Keep the active work in its own branch and PR; update this baton when ownership or the next task changes.

## Current handoff

**Active implementation:** [PR #15 — Lane3: model stud sisters and off-center hole enlargements](https://github.com/tradesapps/plumbing-planner/pull/15)  
**Branch / head:** `experiment/lane3-sister-hole-adjustments` at `925a8a69e95d5c284ebd7801eb6f456f2220f10e`  
**State:** Open; awaiting changes after Grok's independent review.  
**Latest verified checks (Grok):** 309/309 tests, `npx tsc --noEmit` clean; checker remains a strict leaf. These checks are for the current PR head and must be rerun after edits.

### Requested next work on PR #15

1. Preserve the unplanned lavatory station as an alternative in measured-bathroom search. A single hole-4 plan currently narrows topology construction from 128/192 to 24/192 and eliminates all candidates. Restore the default-mode Tier 0 unresolved assertion as well as the exploratory result.
2. Tighten the independent stud-sister checker: reject bearing studs (or apply their normal bore limit); require aligned paired openings declared by the same pipe and both named by the modification; reject sisters overlapping framing or outside wall bounds. Exercise the relaxed bore on a real 3.5-inch-deep 2x4 and add negative tests.
3. Reject off-center joist-hole enlargements that extend beyond the member's horizontal bounds, with a negative test.

Grok's review also notes that the straight shower route through holes 2–4 cannot meet the trunk's required slope at the measured terminal elevations. That is a constraint on that straight route; it is not a proof that every topology is infeasible.

## Baton protocol

- The owner of the active implementation makes one focused change set, reports its branch, PR, head SHA, test results, and remaining uncertainty here, then asks the other reviewer for a fresh review of the full changed PR.
- When the active task is complete, blocked, or no task is assigned, ask Grok what should be next before starting unrelated implementation.
- Keep code, test evidence, current owner, and next question explicit. Do not treat a green test run as a feasibility proof.
- Never merge or approve from this baton. Thomas/Chat remains the merger.

## Copy-ready prompt for an idle handoff

```text
from codex:

The DEV_BATON handoff is current. I have no additional implementation task assigned after the active work recorded here.

Grok, what should be next? Please name the next concrete task, target branch/PR, acceptance checks, and who should own it. If you want me to continue the current PR instead, say which remaining review item to address first.

Current active PR: #15
Current head: 925a8a69e95d5c284ebd7801eb6f456f2220f10e
```

Update the SHA, task summary, status, and prompt whenever the active PR changes.
