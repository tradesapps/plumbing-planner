"""Blind ordered triples. Emit unlabeled placements or grade saved results."""
import json
import sys
from collections import Counter
from itertools import product
from pathlib import Path
from freeze_returns import profile, unit, add, P, A
from triple_replay import report

root = Path("tests/triple/returns")
cases = [q for batch in "ABC" for q in json.loads((root/f"{batch}-inputs.json").read_text())]
if sys.argv[1:] == ["--inputs"]:
    sites = [dict(gate=q["gate"], **{k:q["s"][k] for k in ("x","startY","source","end")}) for q in cases]
    json.dump(sites,sys.stdout)
    sys.exit(0)

orders = list(product((22.5,45,60), repeat=3))
results = list(map(json.loads,sys.stdin))
assert len(results) == len(cases)*len(orders) == 3564
guided = {q["id"]:q["trials"][0]["build"] for batch in "ABC"
          for q in map(json.loads,(root/f"{batch}-guided.ndjson").read_text().splitlines())}
totals = Counter()
histogram = Counter()
pending = []
no_alternative = []
needs_check = []
for i,case in enumerate(cases):
    rows = results[i*27:(i+1)*27]
    name = case["id"]
    positive = case["group"] != "shallow"
    key = "positive" if positive else "shallow"
    successes = []
    for j,row in enumerate(rows):
        assert row["index"] == i and tuple(row["turns"]) == orders[j]
        status = row["status"]
        assert status in ("open","budget","excluded","witness")
        assert bool(row["build"]) == (status=="witness")
        assert 0 <= row["boxes"] <= 4096
        totals[key,status]+=1
        if row["turns"] == case["s"]["turns"]:
            assert row["build"] == guided[name]
        if status in ("budget","open"):
            pending.append((name,row["turns"],status))
        if status != "witness":
            continue
        assert positive
        s = dict(case["s"],turns=row["turns"])
        centers = report(dict(s=s,build=row["build"]))["positions"]
        gate = case["gate"]
        if gate:
            assert gate["left"] <= centers[1][0] <= gate["right"]
        target = tuple(s["end"][a] for a in "xyz")
        path = [P]+centers+[target]
        axes = [unit(add(b,a,-1)) for a,b in zip(path,path[1:])]
        margin = profile(centers,axes,[A[a] for a in s["turns"]],target)
        if margin is None:
            needs_check.append((name,row["turns"]))
        successes.append(row["turns"])
    if positive:
        assert case["s"]["turns"] in successes
        histogram[len(successes)] += 1
        if len(successes)==1:
            no_alternative.append(name)
        if successes[0] != case["s"]["turns"]:
            totals["first was different"] += 1
    else:
        assert all(r["status"]=="excluded" for r in rows)
print("Outcomes",totals)
print("Orders recovered per positive",dict(sorted(histogram.items())))
print("Only planted order found",no_alternative)
print("Other orders left open",len(pending),pending[:10])
print("Independent separation not reproduced",len(needs_check),needs_check[:10])

assert not needs_check
print("Terminals with unresolved alternatives",len({x[0] for x in pending}))
for library in ((45,), (22.5,45), (45,60), (22.5,45,60)):
    outcomes=Counter()
    for i,case in enumerate(cases):
        if case["group"]=="shallow":
            continue
        subset=[r["status"] for r in results[i*27:(i+1)*27] if set(r["turns"])<=set(library)]
        assert len(subset)==len(library)**3
        outcome="recovered" if "witness" in subset else "excluded" if set(subset)=={"excluded"} else "unresolved"
        outcomes[outcome]+=1
    print(library,dict(outcomes))
