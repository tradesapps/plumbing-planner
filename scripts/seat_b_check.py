"""Independent axial projections from the two mating faces."""
import json,sys
from cross_b_check import inspect,pt

rows=json.load(sys.stdin)
passes=0
for trial in rows:
    r,p=trial["r"],trial["packet"]
    need=27/32 if r["plan"]=="whole" else .75
    assert r["margin"]==r["headroom"]-need
    assert r["pass"]==(r["headroom"]>=need)==bool(p)
    if not p:continue
    passes+=1
    inspect(p)
    upper=p["crossingB"]
    assert upper["seating"]==r
    runs=upper["pipes"]
    start=pt(runs[0]["a"])
    lift=pt(upper["connector"]["b"])[1]-start[1]
    assert lift==27/32
    top=pt(runs[4]["b"])[1]
    last=pt(runs[4]["a"])[1]
    assert last+1+lift<r["ceiling"]
    assert top+need<=r["ceiling"]
    # The central vertical spans the vent throughout. Both pairs
    # of offset fittings stay clear in elevation even at the extremes.
    low,high=[pt(v)[1] for v in upper["vent"]]
    assert pt(runs[2]["a"])[1]-.5+2.75+lift<low-.95
    assert pt(runs[2]["b"])[1]+.5-2.75>high+.95
    assert upper["clearance"]>.14
print(len(rows),"orders and limits,",passes,"positive reconstructions")
assert (len(rows),passes)==(30,18)
