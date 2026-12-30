"""Verify successful marks and all closer marked elevations independently."""
import sys,json
from math import hypot,dist
from collections import Counter
from run_stops_check import cover, N, holes, inspect, pt, radial

count=Counter()
worst=0
boxes=0
replayed=0
for base,trial in zip(map(json.loads,open(sys.argv[1])),map(json.loads,sys.stdin),strict=True):
    assert trial["request"]==base["request"]
    depth=trial["request"]["depth"]+1/32
    end=base["vent"]["ends"][1]
    initial=end[1]+1.13/hypot(1,48)+5.32*2**-.5
    signed=[]
    attempts=trial["marks"]
    seen=[]
    for row in attempts:
        shift=row["shift"]
        assert shift*64==int(shift*64) and abs(shift)<=1/16
        seen.append(int(shift*64))
        y=initial+shift
        p=row["diagnostic"]
        if not p:
            assert row["judge"]=="excluded"
            boxes+=cover(None if row["shapeOnly"] else depth,y,N("2.025"),1/64)
            continue
        assert row["judge"]=="found" and p["crossingB"]["extra"]==depth
        assert abs(pt(p["upper"]["station"])[1]-y)<1e-10
        for k in ("below","above"):
            x,h,z=pt(row["first"][k])
            worst=max(worst,dist((x,h+shift,z),pt(p["upper"]["tie"][k])))
        w=pt(p["wallB"]["wall"])
        assert list(w)==base["drop"][0]
        assert dist((w[0],w[1]-p["wallB"]["beforeBends"][0],w[2]),base["drop"][1])<1e-10
        a,b=map(pt,p["crossingB"]["vent"])
        axis=tuple((j-i)/dist(a,b) for i,j in zip(a,b))
        assert max(radial((x+s,h,z),a,axis,2.025) for x,h,z in holes for s in (-.75,.75))+1/64<1.0625
        worst=max(worst,inspect(p,p["crossingB"]["vent"]))
        signed.append(int(shift*64))
        replayed+=1
    k=min(map(abs,signed)) if signed else 4
    assert sorted(seen)==list(range(-k,k+1))
    assert trial["status"]==("nearest" if signed else "excluded")
    count[tuple(signed)]+=1
assert sum(count.values())==125 and worst<1e-9
print(count,boxes,"grade boxes",replayed,"witnesses",worst)
