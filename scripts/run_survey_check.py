"""Independent adverse face and chase verification. No rerouting per error."""
from run_stops_check import cover, N, radial, holes, inspect, pt, dist
from collections import Counter
import json,sys
from math import hypot
count=Counter()
boxes=0
worst=0
error=1/64
for baseline,trial in zip((p for p in map(json.loads,open(sys.argv[1])) for _ in range(3)),map(json.loads,sys.stdin),strict=True):
    request=baseline["request"]
    assert request==trial["request"]
    d=request["depth"]+trial["gain"]-1/32
    assert trial["depth"]==d
    end=baseline["vent"]["ends"][1]
    y=end[1]+1.13/hypot(1,48)+5.32*2**-.5
    status=trial["status"]
    count[(trial["gain"],status,trial["shapeOnly"])]+=1
    assert status in ("pass","allowance","excluded")
    if status!="pass":
        boxes+=cover(None if trial["shapeOnly"] else d,y,N("2.025"),error)
    if status=="excluded":
        assert trial["diagnostic"] is None
        boxes+=cover(d,y,N("1.9"),error)
        continue
    p=trial["diagnostic"]
    assert p["crossingB"]["extra"]==d
    worst=max(worst,inspect(p,p["crossingB"]["vent"]))
    for k in ("above","below","join"):
        worst=max(worst,dist(pt(trial["first"][k]),pt(p["upper"]["tie"][k])))
    assert abs(pt(trial["first"]["join"])[1]-y)<1e-10
    w=pt(p["wallB"]["wall"])
    assert list(w)==baseline["drop"][0]
    assert dist((w[0],w[1]-p["wallB"]["beforeBends"][0],w[2]),baseline["drop"][1])<1e-10
    a,b=map(pt,p["crossingB"]["vent"])
    axis=tuple((j-i)/dist(a,b) for i,j in zip(a,b))
    def fits(od):
        return max(radial((x+s,h,z),a,axis,od) for x,h,z in holes for s in (-.75,.75))+error<1.0625
    assert fits(1.9) and fits(2.025)==(status=="pass")
assert sum(count.values())==375 and worst<1e-8
print(count,boxes,"intervals",worst)
