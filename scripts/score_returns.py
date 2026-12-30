"""Score a recorded discovery run without feeding its reference into search."""
import sys,json
from pathlib import Path
from collections import Counter
from triple_replay import report
from freeze_returns import profile,unit,add,P,A
from math import hypot
name=sys.argv[1]
root=Path("tests/triple/returns")
cases=json.loads((root/(name+"-inputs.json")).read_text())
key=json.loads((root/(name+"-answers.json")).read_text())
results=list(map(json.loads,sys.stdin))
assert [r["id"] for r in results]==[q["id"] for q in cases]
def replay(q,build):
    s=q["s"]
    r=report(dict(s=s,build=build))
    centers=r["positions"]
    if q["gate"]:
        assert q["gate"]["left"]<=centers[1][0]<=q["gate"]["right"]
    target=tuple(s["end"][k] for k in "xyz")
    path=[P]+centers+[target]
    axes=[unit(add(b,a,-1)) for a,b in zip(path,path[1:])]
    return profile(centers,axes,[A[x] for x in s["turns"]],target)
for j in range(len(results[0]["trials"])):
    score=Counter()
    missed=[]
    for q,r in zip(cases,results):
        positive=q["id"] in key
        proof=r["proof"]["status"]
        build=r["trials"][j]["build"]
        assert not (positive and proof=="excluded"),q["id"]
        if positive:
            if build:
                clearance=replay(q,build)
                score["verified" if clearance else "needs second profile check"]+=1
            else:
                missed.append(q["id"])
        else:
            assert not build
            score[proof]+=1
    print(name,results[0]["trials"][j]["step"],dict(score),missed)
