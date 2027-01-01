"""Replay straight legs, nominal face spacing and regular stud crossings.
Read room-forecast.ts JSON from stdin. Do not save private cases in the repo.
"""
import json
import math
import sys
from collections import Counter

def near(a, b):
    assert abs(a - b) < 1e-8, (a, b)

def check(lines, counts):
    for l in lines:
        a, b = l["a"], l["b"]
        dx, dz = a["x"]-b["x"], a["z"]-b["z"]
        drop = a["y"]-b["y"]
        near(drop, l["fall"])
        near(dx*dx+dz*dz, l["run"]**2)
        assert drop > 0
        if dx or dz:
            near(drop*48, math.sqrt(dx*dx+dz*dz))
            near(l["slope"], .25)
            counts["pitched"] += 1
        else:
            assert l["slope"] is None
            counts["vertical"] += 1

def room(c, counts):
    w, v, s = c["wc"], c["lav"], c["site"]
    near(w["points"][0]["x"],s["sinkX"] if c["key"]=="swap" else s["wcX"])
    near(w["points"][0]["z"],s["wcZ"])
    near(w["points"][0]["y"],0)
    near(s["datumY"],v["entry"]["y"] if s["main"] else v["points"][0]["y"])
    near(48*(v["faceY"]-v["entry"]["y"]),
         math.dist([v["face"][k] for k in "xz"], [v["entry"][k] for k in "xz"]))
    check(c["main"], counts)
    for group, offsets in [
        (w, {"329":3.4375,"321":1.75,"400":3.03125}),
        (v, {"321":1.125,"304":2.75,"400":1.71875,"401":2.5,"502":4.75,"601":4.28125})
    ]:
        check(group["legs"],counts)
        for a,b,l in zip(group["points"],group["points"][1:],group["legs"]):
            assert a==l["a"] and b==l["b"]
            if a["part"] in offsets and b["part"] in offsets:
                gap = math.dist([a[k] for k in "xyz"],[b[k] for k in "xyz"])-offsets[a["part"]]-offsets[b["part"]]
                near(gap,l["gap"])
                assert gap>0
                counts["face_pairs"] += 1
    if s["main"]:
        m=s["main"]
        for l in c["main"]:
            for p in [l["a"],l["b"]]:
                near(p["x"],m["x"])
                near(p["y"]+(p["z"]-m["z"])/48,m["y"])
        assert c["main"][0]["b"] == v["points"][-1]
        if c["key"]=="swap":
            # Derive distance left for the two straight returns after the diagonals.
            budget=(s["top"]-3.09375-m["y"])*48
            base=s["wcZ"]+m["z"]+s["sinkX"]-s["wcX"]-6*(2-math.sqrt(2))
            near(2*w["maxEndRun"],budget-base)
    else:
        assert c["main"][0]["a"]==v["points"][-1] and c["main"][0]["b"]==w["points"][-1]
    found=[]
    for l in v["legs"]:
        a,b=l["a"],l["b"]
        if min(a["y"],b["y"])<0 or not l["run"]:
            continue
        for axis,across in [("x","z"),("z","x")]:
            if a[across]!=b[across] or a[across] not in (1.75,s["depth"]-1.75):
                continue
            for t in range(16,int(max(s["width"],s["depth"])),16):
                if (a[axis]-t)*(b[axis]-t)>=0:
                    continue
                y=a["y"]-abs(t-a[axis])/48
                found.append((t,a[across],y) if axis=="x" else (a[across],t,y))
    assert len(found)==len(v["bores"])
    for b in v["bores"]:
        assert min(math.dist((b["x"],b["z"],b["y"]),pt) for pt in found)<1e-9
        # Normal distance from the two closest axial bore lips to the pitched axis.
        near((1.03125-b["gap"])*48-.75,1.0125*math.sqrt(2305))
        counts["stud_bores"]+=1
    counts["rooms"]+=1

if __name__=="__main__":
    results=Counter()
    cases=json.load(sys.stdin)
    assert cases
    for c in cases:
        room(c,results)
    print(dict(results))
