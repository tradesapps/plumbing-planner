"""Rational dual check on possible second-center X linear functionals."""
import json,sys
from fractions import Fraction as F
from collections import Counter

cases={r["id"]:r for key in "AB" for r in json.load(open("tests/triple/returns/"+key+"-inputs.json"),parse_float=F) if r["gate"]}
counts=Counter()
answers={r["id"]:r for r in map(json.loads,open(sys.argv[1]))} if len(sys.argv)>1 else {}
for row in map(json.loads,sys.stdin):
    q=cases.pop(row["id"])
    s=q["s"]
    e=s["end"]
    g=e["grade"]/12
    X=abs(e["x"]-s["x"])
    lo,hi=sorted(abs(k-s["x"]) for k in q["gate"].values())
    assert lo>0 and hi-lo==q["gate"]["right"]-q["gate"]["left"]
    r=F(1,16)
    def check(key,R):
        # For m=aX+bH take both signs. S=|a|+(1+g)|b|.
        # Total window implies S <= (hi-lo)/(2r).
        # The nearer extreme needs |a X + b H| - r S >= lo.
        # Maximize that over four vertices of the relaxed coefficient diamond.
        top=F(-3,4)-R
        slopes=[X]+[abs(y-e["y"]-g*e["z"])/(1+g) for y in (e["y"],top)]
        support=max((v-r)*(hi-lo)/(2*r) for v in slopes)
        excluded=support<lo
        assert excluded==row[key]["excluded"],row["id"]
        limit=max(slopes)*(hi-lo)/(hi+lo)
        assert abs(row[key]["maxError"]-limit)<1e-12
        assert abs(row[key]["needed"]-(lo+hi)*r/max(slopes))<1e-12
        return excluded
    result="deck" if check("deck",F(0)) else "open"
    if check("profile",F(3,2)):
        if result=="open":result="profile"
    else:assert result=="open"
    outcome="unknown"
    if answers:
        out=answers[row["id"]]
        outcome="open" if out["status"]=="open" else len(out["rolls"])
        if outcome==3:assert result=="open"
    counts[(result,outcome)]+=1
assert not cases
print(counts)
