"""Reconstruct rounded failures and rigid recoveries from local-frame rolls."""
import json
import sys
from collections import Counter
from math import ceil, floor
from pathlib import Path
from statistics import median
from triple_replay import run, report
from freeze_returns import A, P, add, profile, unit

root = Path("tests/triple/returns")
cases = {q["id"]: q for batch in "ABC" for q in json.loads((root/f"{batch}-inputs.json").read_text())}
originals = {q["id"]:q["trials"][0]["build"] for batch in "ABC"
             for q in map(json.loads,(root/f"{batch}-guided.ndjson").read_text().splitlines())}
rows = list(map(json.loads,sys.stdin))
assert [row["id"] for row in rows] == [n for n,b in originals.items() if b]
counts = Counter()
errors = []
uncertain = []
for row in rows:
    name = row["id"]
    q = cases[name]
    b = originals[name]
    s = q["s"]
    inside = b["cuts"][1:3]
    nearest = [floor(16*v+.5)/16 for v in inside]
    assert nearest == [row["x"],row["y"]]
    raw = run(s,dict(b,cuts=[b["cuts"][0],*nearest,b["cuts"][3]]))
    assert abs(raw["error"]-row["error"])<1e-9 and raw["direction"]<1e-9
    errors.append((raw["error"],name))
    counts["within 1/16 but off target"] += 1e-8 < raw["error"] <= 1/16
    if row["same"]:
        assert not row["adjacent"] and not row["other"]
    for mode in ("same","other","adjacent"):
        result = row[mode]
        if result is None:
            continue
        counts[mode] += 1
        turns,build = result["turns"],result["build"]
        assert (turns==s["turns"]) == (mode!="other")
        marks = build["cuts"][1:3]
        if mode=="adjacent":
            assert marks!=nearest
            assert all(16*m in (floor(16*c),ceil(16*c)) for c,m in zip(inside,marks))
        else:
            assert marks==nearest
        centers = report(dict(s=dict(s,turns=turns),build=build))["positions"]
        gate=q["gate"]
        if gate:
            assert gate["left"]<=centers[1][0]<=gate["right"]
        target=tuple(s["end"][k] for k in "xyz")
        path=[P]+centers+[target]
        axes=[unit(add(b,a,-1)) for a,b in zip(path,path[1:])]
        if profile(centers,axes,[A[x] for x in turns],target) is None:
            uncertain.append((name,mode))
    counts["both alternatives"] += bool(row["other"] and row["adjacent"])
    counts["no recovery"] += not any(row[k] for k in ("same","other","adjacent"))
print("Independent replays",len(rows),counts)
print("Unchanged rolls and tails",min(errors),median(x for x,_ in errors),max(errors))
print("Unresolved profile checks",uncertain)
assert len(rows)==108 and not uncertain
