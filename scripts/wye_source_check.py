"""Reconstruct both 601s from the receiving ends and the held feed."""
from math import dist
from collections import Counter
import sys,json
from tandem_check import origin,destination,b0,u,d,pt,along,c
from flat_main_check import distances

counts=Counter()
worst=0
for line in sys.stdin:
    r=json.loads(line)
    b=r["b"]
    for key,up,down in [("lookup",(.88,4.63),(.88,4.63)),("print",(13/16,149/32),(13/16,149/32)),
                        ("changeAOnly",(.88,4.63),(13/16,149/32))]:
        m=r[key]
        first,link,last=m["main"]
        errors=[]
        def walk(start,axis,p):
            errors.append(dist(start,pt(p["a"])))
            end=along(start,axis,p["length"])
            errors.append(dist(end,pt(p["b"])))
            return end
        end=walk(origin,u,first)
        jb=along(end,u,5-up[0])
        end=walk(along(end,u,5),u,link)
        ja=along(end,u,5-down[0])
        end=walk(along(end,u,5),u,last)
        errors.extend([dist(jb,along(origin,u,b/c)),dist(ja,pt(m["ja"])),dist(end,destination),
                       abs(last["length"]-r["tail"]-1.5),abs(link["length"]-3-m["gap"])])
        tb=along(walk(b0,u,m["feedB"]),u,1.5)
        ta=along(walk(pt(r["lookup"]["feedA"]["a"]),u,m["feedA"]),u,1.5)
        for t,j,dim,k in [(tb,jb,up,"diagB"),(ta,ja,down,"diagA")]:
            stop=walk(along(t,d,1.5),d,m[k])
            errors.append(dist(along(stop,d,dim[1]),j))
        assert m["feedB"]==r["lookup"]["feedB"]
        assert m["diagB"]["a"]==r["original"]["a"]
        miss=dist(pt(m["diagB"]["b"]),pt(r["original"]["b"]))
        assert abs(miss-(.02625 if key=="print" else 0))<1e-9
        if m["gap"]>0:
            pair={"a":{"turn":m["ta"],"join":m["ja"]},"b":{"turn":m["tb"],"join":m["jb"]}}
            margins=distances(pair,(up[0],down[0]))
            assert abs(min(margins)-m["tight"])<1e-8
        worst=max(worst,max(errors))
        assert worst<1e-8
    assert abs(r["lookup"]["gap"]-r["changeAOnly"]["gap"])<1e-8
    assert abs(r["setbackLimit"]-((144-b)/c-9.75-r["tail"]))<1e-8
    counts["sites"]+=1
    if r["lookup"]["margin"]<0<=r["print"]["margin"]:counts["reserve flips"]+=1
    if r["lookup"]["gap"]<0<=r["print"]["gap"]:counts["seat flips"]+=1
assert counts["sites"]==585
print(dict(counts),worst)
