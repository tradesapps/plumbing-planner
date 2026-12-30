"""Replay all alternate orders for the five missed fixed-order trials."""
from collections import Counter
import json,sys
from freeze_returns import profile,unit,add,P,A
from triple_replay import report
rows={q["id"]:q for batch in "AB" for q in json.load(open("tests/triple/returns/"+batch+"-inputs.json"))}
seen=set()
count=Counter()
for row in map(json.loads,sys.stdin):
    key=row["id"],tuple(row["turns"])
    assert key not in seen
    seen.add(key)
    q=rows[row["id"]]
    count[(row["id"],row["status"])]+=1
    if not row["build"]:continue
    s=dict(q["s"],turns=row["turns"])
    r=report(dict(s=s,build=row["build"]))
    centers=r["positions"]
    if q["gate"]:assert q["gate"]["left"]<=centers[1][0]<=q["gate"]["right"]
    target=tuple(s["end"][k] for k in "xyz")
    path=[P]+centers+[target]
    axes=[unit(add(b,a,-1)) for a,b in zip(path,path[1:])]
    clearance=profile(centers,axes,[A[x] for x in s["turns"]],target)
    if clearance is None:print("Needs profile comparison",key)
assert len(seen)==135
print(count)
