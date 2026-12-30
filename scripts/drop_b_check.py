"""Walk B from the wall. Join the independent main and shower replays at a datum."""
import json
import sys
from collections import Counter
from math import dist, hypot, radians, sin, cos, sqrt
from tandem_check import inspect as dual, b0, pt, u, along
from combine_check import inspect as joined


def spin(x, y, angle):
    a, b = cos(radians(angle)), sin(radians(angle))
    return (tuple(a*i+b*j for i,j in zip(x,y)), tuple(a*j-b*i for i,j in zip(x,y)))


def inspect(row):
    r = row["wallB"]
    p = pt(r["wall"])
    hole=pt(r.get("holeAxis",r["wall"]))
    assert hole == (23.625, 4.6875, 1.75) and p[1]==hole[1]
    shift=p[0]-hole[0]
    assert abs(shift-r.get("shift",0))<1e-12
    forward=p[2]-hole[2]
    assert abs(forward-r.get("forward",0))<1e-12
    travel=hypot(shift,forward)
    assert travel<=.125
    if "boreGap" in r:
        assert abs(.125-travel-r["boreGap"])<1e-12
        assert abs(.0625-travel-r["allowanceGap"])<1e-12
    if travel:
        assert r["parts"] in ([319,323,326],[319,326,326,321,326]) and travel<=.0625
    assert pt(r["datum"]) == b0 and r["boreDiameter"] == 2.625
    assert min(abs(p[0]-x) for x in (11.25,27.25)) > 1.3125+.75
    assert 1.3125 < p[2] < 3.5-1.3125
    assert r["source"] in ("print","table")
    a,b,c = (1.25, .6875, .5) if r["source"]=="print" else (1.31,.69,.69)
    if len(r["parts"]) == 3:
        assert r["source"]=="print" and r["parts"]==[319,323,326]
    elif len(r["parts"]) == 5:
        assert r["source"]=="table" and r["parts"]==[319,326,326,321,326]
        assert r["beforeBends"][3]+.69+1.5 > 3.75
    elif len(r["parts"]) == 4:
        assert r["source"]=="print" and r["parts"]==[319,323,324,324]
    else:
        assert r["parts"][:5] == [319,326,326,324,324] and r["parts"][5] in (324,326)
        assert len(r["parts"])==6
    assert len(r["parts"]) == len(r["rolls"]) == len(r["beforeBends"])
    f,right,normal = (0,-1,0),(0,0,1),(-1,0,0)
    margins = []
    errors = []
    def ring(point,axis=None,radius=1.5):
        x,y,_=point
        dx,dy = (radius*sqrt(1-axis[i]**2) for i in range(2)) if axis else (radius,radius)
        margins.extend((x-dx-16.75,31.25-x-dx,y-dy+9.25,-y-dy))
    for i,(part,angle,length) in enumerate(zip(r["parts"],r["rolls"],r["beforeBends"])):
        if part in (323,326):
            assert length is None
            ring(p,f)
        else:
            assert length >= 1.5
            if i:
                ring(p,f,1.1875)
            p=along(p,f,length)
            if i:
                ring(p,f,1.1875)
            else:
                errors.append(abs(r["deckGap"] + p[1]+.75))
            ring(along(p,f,-.75),f)
        p=along(p,f,{319:a,321:1.5,323:2.125,326:1.5,324:c}[part])
        ring(p)
        right,normal=spin(right,normal,angle)
        f,right=spin(f,right,60 if i==0 else 45 if part in (321,323) else 22.5)
        assert -48*f[1] >= hypot(f[0],f[2])-1e-10
        p=along(p,f,{319:a,321:1.5,323:1.46875,326:b,324:c}[part])
        ring(along(p,f,.75),f)
    errors.append(dist(f,u))
    combined="combined" in row
    branch=row["combined" if combined else "shared"]["b"]
    feed=branch["feed"]
    collar=r["coupling"]
    if collar:
        assert not combined and feed == row["pins"]["fixedFeed"]
        assert collar["part"] == "100" and collar["socket"] == 27/32
        tail=r["tail"]
        assert tail["length"]>=.75+27/32
        errors.append(dist(p,pt(tail["a"])))
        p=along(p,f,tail["length"])
        errors.append(dist(p,pt(tail["b"])))
        for key,progress in (("start",-27/32),("before",0),("after",1/8),("end",31/32)):
            point=along(p,f,progress)
            errors.append(dist(point,pt(collar[key])))
            ring(point)
        p=along(p,f,1/8)
        errors.append(dist(p,b0))
    else:
        assert r["tail"] is None and not row["pins"].get("fixedFeed")
        assert p[2]<48
        errors.append(dist(along(p,f,(48-p[2])/f[2]),b0))
    errors.append(dist(p,pt(feed["a"])))
    end=along(p,f,feed["length"])
    errors.append(dist(end,pt(feed["b"])))
    ring(p,f,1.1875)
    ring(end,f,1.1875)
    assert min(margins)>=-1e-10 and min(margins)<=r["deckGap"]+1e-8
    # Use a temporary section of the unbroken feed for the older downstream
    # ray check. This is never an extra pipe in the exported assembly.
    saved=branch["feed"]
    branch["feed"]=dict(saved,a=dict(zip("xyz",b0)),length=dist(b0,pt(feed["b"])))
    try:
        errors.append((joined if combined else dual)(row))
    finally:
        branch["feed"]=saved
    assert max(errors)<1e-8
    return max(errors)


if __name__ == "__main__":
    rows=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    if isinstance(rows,dict):
        print("Maximum error",inspect(rows))
    else:
        print(Counter("combined" if "combined" in r else "held" if r["wallB"]["coupling"] else "free" for r in rows))
        print("Maximum error",max(map(inspect,rows)))
