"""Check a single build against independent extreme site readings."""
from math import hypot,sin,cos,pi
import sys,json
from head_replay import radial,pt
from cross_b_check import inspect
from vent_between_check import lost,pin,holes
def replay(v,depth,r,held):
    global replays
    if not v:return
    if "packet" not in v:
        assert held and v["floor"]>depth and v["status"]=="blocked"
        return
    p=v["packet"]
    vent=p["crossingB"]["vent"]
    assert inspect(p,vent)<1e-8
    if held:assert p["upper"]["link"]==4.625
    a,b=map(pt,vent)
    axis=tuple((j-i)/p["upper"]["run"] for i,j in zip(a,b))
    rear=pt(p["crossingB"]["pipes"][2]["a"])[2]+depth-r-1.5
    assert abs(rear-v["wall"])<1e-9
    for od,name in [(1.9,"gap"),(2.025,"reserve")]:
        def room(dy,dz):
            return 1.0625-max(radial((x+w,y+dy,z+dz),a,axis,od)
                for x,y,z in holes for w in [-.75,.75])
        worst=room(0,0)-r
        assert abs(worst-v[name])<1e-9
        # Evaluate actual shifted bores on the boundary independently.
        for j in range(12):
            theta=j*pi/6
            assert room(r*cos(theta),r*sin(theta))>=worst-1e-10
    expected="blocked" if min(rear,v["gap"])<0 else "allowance" if v["reserve"]<0 else "conditional"
    assert expected==v["status"]
    replays+=1
replays=boxes=exclusions=cases=recovered=0
for row in map(json.loads,sys.stdin):
    d,r,held=row["depth"],row["r"],row["held"]
    best=row["best"]
    replay(best,d,r,held)
    replay(row["baseline"],d,r,held)
    if row["baseline"]["status"]=="blocked" and best and best["status"]=="conditional":recovered+=1
    for key in ("physical","full"):
        if row[key]=="found":
            assert best and (best["status"]=="conditional" or (key=="physical" and best["status"]=="allowance"))
            continue
        assert row[key]=="excluded"
        todo=[(4.625,4.625)] if held else [(4.375,4.875)]
        while todo:
            lo,hi=todo.pop()
            boxes+=1
            if lost(lo,hi,key=="full",pin(d-r),pin(r)):continue
            assert hi-lo>1e-9 and boxes<10000
            mid=(lo+hi)/2
            todo.extend([(lo,mid),(mid,hi)])
        exclusions+=1
    cases+=1
assert cases==40
print(cases,"cases",replays,"replays",exclusions,"exclusions",boxes,"boxes",recovered,"recovered")
