"""Replay a common marked cut at steeper grade against all held lower pins."""
import json,sys
from math import dist,hypot
from collections import Counter
from pathlib import Path
from head_replay import radial
from cross_b_check import inspect,pt
from vent_between_check import holes

trials=map(json.loads,Path("tests/pass/pins/frozen.ndjson").read_text().splitlines())
count=Counter()
fixed=None
worst=0
least=float("inf")
for base,first,trial in zip(trials,map(json.loads,open(sys.argv[1])),map(json.loads,sys.stdin),strict=True):
    req=base["request"]
    assert first["request"]==trial["request"]==req
    p=trial["packet"]
    count[first["released"]["status"],trial["found"]]+=1
    if not p:continue
    assert trial["coverage"]=="marks" and trial["found"]=="pass"
    sel=p["selection"]
    wall=p["wallB"]
    a=pt(wall["wall"])
    assert p["pins"]["drop"]==sel["ends"]["drop"]==first["drop"]
    assert list(a)==first["drop"][0]
    assert dist((a[0],a[1]-wall["beforeBends"][0],a[2]),first["drop"][1])<1e-10
    assert p["upper"]["pitch"]==0.26 and p["upper"]["link"]==4.59375
    assert req["depth"]==p["crossingB"]["extra"]==sel["setup"]["depth"]
    keep=[p["pins"][k] for k in ("fixedFeed","initialB","riser","holes")]
    if fixed is None:fixed=keep
    assert fixed==keep and list(map(pt,p["pins"]["holes"]))==holes
    if first["released"]["packet"]:
        assert first["released"]["packet"]["wallB"]==wall
    a,b=map(pt,p["crossingB"]["vent"])
    axis=tuple((j-i)/dist(a,b) for i,j in zip(a,b))
    assert abs(12*axis[1]/hypot(axis[0],axis[2])-.26)<1e-12
    assert max(radial((x+s,y,z),a,axis,2.025) for x,y,z in holes for s in [-.75,.75])<1.0625
    least=min(least,p["crossingB"]["clearance"])
    worst=max(worst,inspect(p,p["crossingB"]["vent"]))
print(count,"worst",worst,"least crossing",least)
assert sum(count.values())==125
