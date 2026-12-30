"""Recover lower witnesses and independently reject the upper extra diameter."""
import json,sys
from vent_between_check import lost,pin,holes,radial,pt,inspect
checked=accepted=closed=0
for data in map(json.loads,sys.stdin):
    q,p=data["x"],data["packet"]
    if p:
        assert inspect(p,p["crossingB"]["vent"])<1e-8
        a,b=map(pt,p["crossingB"]["vent"])
        axis=tuple((j-i)/p["upper"]["run"] for i,j in zip(a,b))
        def demand(extra):
            return max(radial((h+s,k,l),a,axis,1.9+extra) for h,k,l in holes for s in [-.75,.75])
        assert demand(q["low"])<1.0625
        if q["high"]==.125 and q["low"]==.125:
            assert q["state"]=="full"
        else:
            assert q["state"]=="bounded" and demand(.125)>1.0625
            assert any(r["state"]=="excluded" and r["extra"]==q["high"] for r in q["checks"])
        accepted+=1
    else:
        assert q["state"]=="excluded"
    if q["state"]=="full":continue
    todo=[(4.375,4.875)]
    while todo:
        a,b=todo.pop()
        checked+=1
        if lost(a,b,False,pin(data["depth"]),extra_od=q["high"] or 0):
            continue
        assert b-a>1e-10 and checked<30000
        m=(a+b)/2
        todo.extend([(a,m),(m,b)])
    closed+=1
assert accepted==7 and closed==5
print(accepted,"witnesses",closed,"exclusions",checked,"independent intervals")
