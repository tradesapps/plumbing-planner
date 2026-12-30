"""Check each layout at both height extremes, the middle and two withheld points."""
import json,sys
from collections import Counter
from math import dist
from four_return_check import replay_chain,A as family,depth
from freeze_returns import A as printed
cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json")) if q["group"]!="shallow"}
kinds=Counter()
smallest=1
checked=0
for row in map(json.loads,sys.stdin):
    q=cases.pop(row["id"])
    kinds[row["status"]]+=1
    if not row["trials"]:
        assert q["id"]=="B05" and row["status"]=="depth"
        # Even the nominal height fails at the requested spacing.
        depth({"id":"B05","least":{"short":.02872}})
        continue
    assert len(row["trials"])==10
    first=row["trials"][7]
    parts=first["s"]["turns"]
    for index,entry in enumerate(row["trials"]):
        source,stops=("print",printed) if index<5 else ("family",family)
        rise=(index%5-2)/32
        end=q["s"]["end"].copy()
        end["y"]+=rise
        adjusted=q|{"s":q["s"]|{"end":end}}
        assert parts==entry["s"]["turns"]
        assert entry["build"]["rolls"]==first["build"]["rolls"]
        corrections=[-rise]+[family[t]-stops[t] for t in parts]+[0]
        cuts=[v+a+b for v,a,b in zip(first["build"]["cuts"],corrections,corrections[1:])]
        assert dist(cuts,entry["build"]["cuts"])<1e-10
        x,frame,clearance=replay_chain(entry,adjusted,source,stops)
        smallest=min(smallest,frame,clearance)
        checked+=1
    if row["status"]=="retained":assert dist(row["previous"]["build"]["cuts"],first["build"]["cuts"])<1e-10
assert not cases
print(kinds,checked,smallest)
