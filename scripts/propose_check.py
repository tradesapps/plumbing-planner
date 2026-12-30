"""Predict every menu slot analytically, then replay each positive from stops."""
import json, sys
from math import hypot
from collections import Counter
from cross_b_check import inspect,pt

def check(data):
    requests,totals=set(),Counter()
    worst=0
    for line in data:
        x=json.loads(line)
        r=x["request"]
        b=r["positions"]["b"]
        key=(b,r["loose"],r["extra"],r["headroom"],r["budget"])
        assert key not in requests
        requests.add(key)
        space=r["extra"]
        # Rear face of the pipe, even on the most favorable side of A,
        # goes outside the original 3.5" wall. Both stud limits included.
        k=(2.192403515432601-1.3273065841911065)/(31.171436210212534+11.05416574438096)
        def z(u):return 1.3273065841911065+k*(u+11.05416574438096)
        assert 3.325-z(26.5-1.1875)>1.25 and z(12+1.1875)+3.325>3.5
        available=(144-b)*hypot(1,1/48)-2.38-5
        if not space:
            assert x["status"]=="bay"
            totals["bay"]+=1
            continue
        if available<5.37:
            state="excluded" if available<3 else "unresolved"
            assert x["status"]=="main" and x["state"]==state
            totals[state]+=1
            continue
        assert x["status"]=="menu"
        slots=[]
        lowers=[(-1/32,3),(-3/64,3)] if r["loose"] else []
        for shift,n in lowers+[(0,4),(0,4),(0,6)]:
            for roll in [False,True]:
                # At the limiting inset wall, distance to projected vent
                # is the vertical plan separation divided by sqrt(1+k²).
                vx=25 if roll else 23.625+shift
                distance=(z(vx)+space-1.5)/hypot(1,k)
                for lift in [27/32,.75]:
                    slots.append((distance>=2.1375 and r["headroom"]>=lift,shift,n,roll,lift))
        tried=slots[:r["budget"]]
        assert x["total"]==len(slots) and x["checked"]==len(tried)
        assert x["complete"]==(len(tried)==len(slots))
        assert [s[0] for s in tried]==x["decisions"]
        assert sorted(x["ids"])==[i+1 for i,s in enumerate(tried) if s[0]]
        totals["trials"]+=len(tried)
        totals["menu"]+=1
        for i,p in zip(x["ids"],x["packets"],strict=True):
            _,shift,n,roll,lift=slots[i-1]
            proof=p["proposal"]
            assert proof["id"]==i and proof["request"]==r and proof["complete"]==x["complete"]
            assert proof["stationB"]==b and proof["stationA"]>=111
            assert proof["feedStart"]==p["shared"]["b"]["feed"]["a"]
            assert proof["feedEnd"]==p["shared"]["b"]["feed"]["b"]
            assert pt(p["wallB"]["wall"])[0]==23.625+shift and len(p["wallB"]["parts"])==n
            t=p["crossingB"]
            assert t["vent"]==proof["vent"] and (t["side"]>0)==roll
            assert t["seating"]["margin"]==r["headroom"]-lift
            runs=t["pipes"]
            assert pt(runs[4]["a"])[1]+1+27/32 < pt(t["upper"])[1]
            low,high=[pt(v)[1] for v in t["vent"]]
            assert pt(runs[2]["a"])[1]-.5+2.75+27/32<low-.95
            assert pt(runs[2]["b"])[1]+.5-2.75>high+.95
            worst=max(worst,inspect(p))
            totals["replays"]+=1
    assert len(requests)==204
    print(len(requests),"requests",dict(totals),"max residual",worst)

if __name__=="__main__":
    check(sys.stdin)
