"""Independently rebuild the corner and blended plans from four or five cuts."""
from collections import Counter
from itertools import product
import json,sys,math
from four_return_check import A as family, replay_chain
from freeze_returns import A as printed

cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json")) if q["group"]!="shallow" and q["id"]!="B05"}
retry=len(sys.argv)>=2
prior={r["id"]:r for r in map(json.loads,open(sys.argv[2]))} if len(sys.argv)==3 else {}
changes=Counter()
baseline={r["id"]:r for r in map(json.loads,open(sys.argv[1]))} if retry else {}
expected=set(product(cases,(True,) if retry else (True,False)))
corners=list(product((-1/16,1/16),repeat=3))
counts=Counter()
checked=separators=0

def blend(d,cuts):
    result=[0]*len(cuts[corners[0]])
    for point in corners:
        a=math.prod(.5+8*x*math.copysign(1,y) for x,y in zip(d,point))
        assert 0<=a<=1
        for i,c in enumerate(cuts[point]):result[i]+=a*c
    return result

for line in sys.stdin:
    row=json.loads(line)
    q=cases[row['id']]
    pin=row['pinned']
    expected.remove((q['id'],pin))
    status=row['status']
    if retry:
        old=baseline[q['id']]
        how=row["method"]
        assert old["reported"]==row["original"]
        assert (how=="original")==(old["held"]=="pinned")
        if prior:
            assert row["before"]==prior[q["id"]]["method"]
            changes[row["before"],how]+=1
        if how in {"held","original","anchored"}:assert row["fixed"]==row["original"]
        elif how=="previous cut":assert row["fixed"]==old["selected"]
        else:assert how in {"open","new cut","new anchor"} and "selected" not in old
        assert (how=="open")==(status=="open")
        counts[how]+=1
    else:counts[status]+=1
    if status=='open':
        assert row['failure'] and not any(r['plans'] for r in row['refs'])
        continue
    assert pin==(status=='pinned') and not row['failure']
    assert sorted(r["source"] for r in row["refs"])==["family","print"]
    order=None
    for r in row['refs']:
        src=r["source"]
        stops=family if src=="family" else printed
        cuts={tuple(p['d']):p['build']['cuts'] for p in r['plans']}
        assert len(cuts)==11 and all(c in cuts for c in corners)
        for plan in r["plans"]:
            d=tuple(plan["d"])
            assert max(map(abs,d))<=1/16
            end=q['s']['end'].copy()
            for i,k in enumerate("xyz"):end[k]+=d[i]
            target=q|{"s":q["s"]|{"end":end}}
            order=order or plan["s"]["turns"]
            assert plan["s"]["turns"]==order and plan["build"]["rolls"]==row["rolls"]
            if pin:assert plan["build"]["cuts"][0]==row['fixed']
            if d not in corners:assert math.dist(blend(d,cuts),cuts[d])<1e-10
            mid,_,_=replay_chain(plan,target,src,stops,r["normals"])
            if retry and how in {"anchored","new anchor"}:
                assert len(order)==4 and abs(mid-sum(q["gate"].values())/2)<1e-9
                assert cuts[d][1]==cuts[corners[0]][1]
            checked+=1
            separators+=len(r["normals"])
assert not expected
if changes:print(changes)
print(counts,checked,"replays",separators,"common-normal separation checks")
