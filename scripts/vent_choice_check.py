"""Verify six fixed bore faces, clearance to B and both pinned groups."""
from collections import Counter
from math import hypot,dist
import json,sys
from head_replay import radial,pt
from cross_b_check import inspect
rows=list(map(json.loads,sys.stdin))
ref=next(x for x in rows if x["i"]==0 and x["packet"])
outcomes=Counter()
worst=0
for r in rows:
    assert r["holes"]==ref["holes"]
    a,b=map(pt,r["vent"])
    k=(b[2]-a[2])/(b[0]-a[0])
    floor=1.5+2.1375*hypot(1,k)-a[2]-k*(25-a[0])
    assert abs(floor-r["floor"])<1e-9
    def demand(od):
        return max(radial((h["x"]+dx,h["y"],h["z"]),a,pt(r["out"]),od)
                   for h in ref["holes"] for dx in [-.75,.75])
    state=("blocked" if demand(1.9)>1.0625 else "crossing" if floor>r["extra"]
           else "allowance" if demand(2.025)>1.0625 else "conditional")
    assert state==r["status"],(r["cut"],state,r["status"])
    outcomes[state]+=1
    p=r["packet"]
    assert bool(p)==(state in ("allowance","conditional"))
    if p:
        assert p["pins"]==ref["packet"]["pins"]
        assert p["upper"]["fixed"]==ref["packet"]["upper"]["fixed"]
        end=pt(p["upper"]["station"])
        assert abs(end[0]-36)<1e-9 and abs(end[2]-1.53125)<1e-9
        assert abs(dist(a,b)-p["upper"]["run"])<1e-9
        worst=max(worst,inspect(p,r["vent"]))
assert len(rows)==1542
print(dict(outcomes),worst)
