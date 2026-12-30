"""Verify A's six faces, pin coordinates, crossing and all proposed full exports."""
from math import dist,hypot
import sys,json
from collections import Counter
from cross_b_check import inspect,pt
from head_replay import radial

count=Counter()
ref=None
worst=0
for line in sys.stdin:
    q=json.loads(line)
    config=q["s"]
    pins=config["locks"]
    vent=pins.get("vent")
    drop=pins.get("drop")
    if ref is None:ref=q["holes"]
    assert q["holes"]==ref
    count["requests"]+=1
    candidates=set()
    for item in q["records"]:
        if vent:
            assert item["vent"]==vent["ends"] and item["cut"]==vent["cut"]
        if drop:assert item["drop"]==drop
        a,b=item["vent"]
        axis=[(v-u)/dist(a,b) for u,v in zip(a,b)]
        assert dist(axis,item["axis"])<1e-9
        need=max(radial((h["x"]+dx,h["y"],h["z"]),a,axis,2.025)
                 for h in ref for dx in [-.75,.75])
        assert abs(1.0625-need-item["reserve"])<1e-9
        k=axis[2]/axis[0]
        x=25 if item["turn"]=="rolled" else item["drop"][0][0]
        short=1.5+2.1375*hypot(1,k)-a[2]-k*(x-a[0])-config["depth"]
        assert abs(max(0,short)-item["short"])<1e-9
        state="clash" if short>0 else "allowance" if need>1.0625 else "pass"
        assert state==item["status"]
        if state=="pass":candidates.add((tuple(item["drop"][1]),item["turn"]))
        count[state]+=1
    for packet in q["passes"]:
        lower=packet["wallB"]
        choice=packet["selection"]
        start=pt(lower["wall"])
        stop=(start[0],start[1]-lower["beforeBends"][0],start[2])
        pair=choice["ends"]["drop"]
        assert tuple(pair[0])==start and dist(pair[1],stop)<1e-9
        candidates.remove((tuple(pair[1]),choice["turn"]))
        current=choice["ends"]["vent"]["ends"]
        assert [list(pt(p)) for p in packet["crossingB"]["vent"]]==current
        if vent:assert current==vent["ends"]==packet["pins"]["vent"]
        if drop:assert pair==drop==packet["pins"]["drop"]
        assert config==choice["setup"]
        worst=max(worst,inspect(packet,packet["crossingB"]["vent"]))
        count["replayed"]+=1
    assert not candidates
assert count["requests"]==120
print(dict(count),worst)
