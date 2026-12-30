"""Replay the near option using independent seating, angle and support checks."""
import json,sys
from four_return_check import A as family, replay_chain
from freeze_returns import A as printed
from itertools import product
cases={q['id']:q for n in 'AB' for q in json.load(open("tests/triple/returns/"+n+"-inputs.json"))}
prior={q["id"]:q for q in map(json.loads,open(sys.argv[1]))}
marks={"A17":[],"B26":[]}
total=0
for row in map(json.loads,sys.stdin):
    key=row["id"]
    marks[key].append(row["ticks"])
    assert prior[key]["original"]==row["held"]
    if "checks" not in row:continue
    assert key=="B26" and row["ticks"]==11
    q=cases[key]
    assert {t["source"] for t in row["checks"]}=={"print","family"}
    worst=10
    rolls=None
    for t in row["checks"]:
        source=t["source"]
        corners=set(product([-1/16,1/16],repeat=3))
        for plan in t["plans"]:
            cuts=plan["build"]["cuts"]
            assert cuts[0]==row["held"] and plan["minimumExposed"]==11/64
            rolls=rolls or plan["build"]["rolls"]
            assert rolls==plan["build"]["rolls"]
            worst=min(worst,min(cuts[1:-1])-1.5)
            corners.discard(tuple(plan["d"]))
            end=q["s"]["end"].copy()
            for j,k in zip('xyz',plan["d"]):end[j]+=k
            replay_chain(plan,q|{"s":q["s"]|{"end":end}},source,family if source=="family" else printed,t["normals"])
            total+=1
        assert not corners
    assert worst==row["worst"]["visible"] and .25-worst==row["shortfall"]
    assert 11/64<worst<12/64
    print("Minimum visible",worst,"preference shortfall",.25-worst)
assert marks["A17"]==list(range(15,-1,-1)) and marks["B26"]==list(range(15,10,-1)) and total==22
print(total,"verified placements")
