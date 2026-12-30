"""Independent forward kinematics at the corners and inside each band."""
from itertools import product
from collections import Counter
from four_return_check import A as family,replay_chain
from freeze_returns import A as printed
import sys,json
cases={q["id"]:q for k in "AB" for q in json.load(open("tests/triple/returns/"+k+"-inputs.json"))}
before={r["id"]:r for r in map(json.loads,open(sys.argv[1]))}
expected=set(product(["A17","B26"],["family","print"],range(-2,2)))
score=Counter()
checks=0
for r in map(json.loads,sys.stdin):
    key=r["id"]
    q=cases[key]
    b=r["band"]
    src,lo,hi=b["source"],b["low"],b["high"]
    expected.remove((key,src,lo*32))
    assert hi-lo==1/32 and r["original"]==before[key]["original"]
    if not r["plans"]:
        assert "normals" not in r
        continue
    score[(key,src)]+=1
    required=set(product([-1/16,1/16],[lo,hi],[-1/16,1/16]))
    assert len(r["plans"])==11
    for row in r["plans"]:
        x,y,z=row["d"]
        assert max(abs(x),abs(z))<=1/16 and lo<=y<=hi
        required.discard((x,y,z))
        assert row["build"]["cuts"][0]==r["original"]
        assert row["build"]["rolls"]==r["plans"][0]["build"]["rolls"]
        assert row["s"]["turns"]==r["plans"][0]["s"]["turns"]
        end=q["s"]["end"].copy()
        for j,v in zip("xyz",row["d"]):end[j]+=v
        mid,*_=replay_chain(row,q|{"s":q["s"]|{"end":end}},src,family if src=="family" else printed,r["normals"])
        assert abs(mid-sum(q["gate"].values())/2)<1e-9
        checks+=1
    assert not required
assert not expected
print(score,checks,"replays")
