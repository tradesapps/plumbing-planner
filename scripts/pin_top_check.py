"""Join the new proposal to a previously reconstructed upper pipe."""
import sys,json
from cross_b_check import inspect,pt
from math import cos,pi
total=unequal=cases=0
gap=0
seen=set()
for line in sys.stdin:
    data=json.loads(line)
    before=data["seed"]
    inspect(before)
    pipe=before["crossingB"]["pipes"][4]
    seen.add(pt(pipe["a"]))
    cases+=1
    # The original short chase needs a roll. Both planes work in the others.
    expected=[False,True]*5 if data["depth"]==1.59375 else [True]*10
    fixed=data["fixed"]
    assert len(fixed)==10 and expected==[f["shape"] for f in fixed]
    assert not any(f["pass"] for f in fixed)
    assert sorted(p["proposal"]["id"] for p in data["refits"])==[2*(i+1) for i,y in enumerate(expected) if y]
    for p in data["refits"]:
        gap=max(gap,inspect(p))
        t=p["crossingB"]
        assert pipe==t["pipes"][4]==p["pins"]["fixedTop"]
        assert p["pins"]["fixedFeed"]==before["pins"]["fixedFeed"]
        assert t["vent"]==before["crossingB"]["vent"]
        runs=t["pipes"]
        # Face of the lower sleeve relative to the seated lower pipe.
        lift=pt(t["connector"]["b"])[1]-pt(runs[0]["a"])[1]
        # The top receiver socket extends upward 3/4 from the pipe stop.
        socket=pt(runs[3]["b"])[1]+.5*cos(pi/8)+1.25
        limit=pt(pipe["a"])[1]-socket
        f=fixed[p["proposal"]["id"]//2-1]["limits"]
        assert abs(limit-f["maxLift"])<1e-9 and lift==f["minLift"]
        assert abs(lift-limit-51/32)<1e-9 and limit<0<lift
        if pt(runs[0]["a"])[0]!=pt(pipe["a"])[0]:
            unequal+=1
            assert abs(runs[1]["length"]-runs[3]["length"])>1e-6
        total+=1
assert len(seen)==15 and cases==45 and total==375
print(cases,"refits of",len(seen),"design pins,",total,"replays,",unequal,"changed axes, max residual",gap)
