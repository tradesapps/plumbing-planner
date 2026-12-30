"""Check Revit substitutions with rigid frames and an outlet-first interval test."""
from collections import Counter
from itertools import product
import json, sys
from math import dist, hypot
from mpmath import iv
from freeze_returns import A,P,add,unit,profile
from triple_replay import report
from pipe_room_check import pin,N

FAMILY={60:1.31,45:1.5,22.5:.69}

def replay(row,q,stops,gap=.25):
    s=row["s"]
    assert q["s"]|{"turns":s["turns"],"source":"print" if stops==A else "family"}==s
    centers=report(row)["positions"]
    if q["gate"]:assert q["gate"]["left"]<=centers[1][0]<=q["gate"]["right"]
    assert min(row["build"]["cuts"][1:3])>=1.5+gap
    T=tuple(s["end"][k] for k in "xyz")
    pts=[P]+centers+[T]
    axes=[unit(add(b,a,-1)) for a,b in zip(pts,pts[1:])]
    seats=[stops[t] for t in s["turns"]]
    assert profile(centers,axes,seats,T),q["id"]
    return pts,axes

def compare(row,q):
    r=row['printed']
    pts,axes=replay(r,q,A)
    seats=[0]+[FAMILY[t] for t in r['s']['turns']]+[0]
    # Length between two intersections minus both setback distances.
    cuts=[dist(p,t)-a-b for p,t,a,b in zip(pts,pts[1:],seats,seats[1:])]
    error=(0,0,0)
    for u,x,y in zip(axes,r['build']['cuts'],cuts):
        error=add(error,u,x-y)
    h=row["held"]
    assert dist(cuts,h["cuts"])<1e-8 and abs(hypot(*error)-h["error"])<1e-8
    fail="gap" if min(cuts[1:3])<1.75 else "frame" if pts[1][1]+seats[1]+1.5>1e-9 else None
    assert fail==h["fail"]
    if not fail:
        assert dist(cuts,row['build']['cuts'])<1e-8
        assert row["build"]["rolls"]==r["build"]["rolls"]
    return hypot(*error)

def rejects(theta,q,order,gap,stops):
    end=q["s"]["end"]
    slope=pin(end["grade"])/12
    normal=iv.sqrt(1+slope**2)
    a,b,c=(N(t)*iv.pi/180 for t in order)
    # From the outlet, swing back about its axis. Resolve both directions
    # for the previous leg from its fixed tilt and the included bend.
    vx=-iv.sin(c)*iv.sin(theta)
    vy=-(iv.cos(c)*slope+iv.sin(c)*iv.cos(theta))/normal
    vz=(iv.cos(c)-iv.sin(c)*iv.cos(theta)*slope)/normal
    if -vy<1/iv.sqrt(N(2305)):return True
    h2=1-vy**2
    if not h2>0:return False
    along=iv.cos(b)+vy*iv.cos(a)
    rad=iv.sin(a)**2*h2-along**2
    if rad<0:return True
    root=iv.sqrt(N([0,rad.b]) if rad.a<0 else rad)
    faces=[pin(stops[t])+.75 for t in order]
    d=faces[0]+faces[1]+gap
    e=faces[1]+faces[2]+gap
    depth=-pin(end["y"])-pin(end["z"])*slope-.75-faces[0]
    delta=pin(end["x"])-36
    gate=q["gate"]
    for sign in (-1,1):
        ux=(along*vx+sign*root*vz)/h2
        uz=(along*vz-sign*root*vx)/h2
        # Only two unknowns remain, the nonnegative extensions from the
        # shortest two sections. Relax each plane outward before clipping.
        du=iv.cos(a)-slope*uz
        dv=-vy-slope*vz
        residual=delta-d*ux-e*vx
        planes=[(ux,vx,residual),(-ux,-vx,-residual),
                (du,dv,depth-d*du-e*dv),(uz,vz,pin(end["z"])-faces[2]/normal-d*uz-e*vz)]
        if gate:planes.extend([(ux,N(0),pin(gate["right"])-36-ux*d),
                              (-ux,N(0),36-pin(gate["left"])+ux*d)])
        # The real drop and minimum grade bound either extension by 1024".
        poly=[(N(x),N(y)) for x,y in [(0,0),(1024,0),(1024,1024),(0,1024)]]
        for m,n,k in planes:
            def val(p):return m.a*p[0]+n.a*p[1]-k.b
            keep=[]
            for p,t in zip(poly,poly[1:]+poly[:1]):
                v,w=val(p),val(t)
                if not v>0:keep.append(p)
                if (v>0)!=(w>0):
                    if 0 in v-w:return False
                    keep.append(tuple(x+(y-x)*v/(v-w) for x,y in zip(p,t)))
            poly=keep
            if not poly:break
        if poly:return False
    return True

def exclude(q,order,gap=.25,stops=FAMILY):
    todo=[(-1,1)]
    boxes=0
    while todo:
        lo,hi=todo.pop()
        boxes+=1
        if rejects(N([lo,hi])*iv.pi,q,order,gap,stops):continue
        assert hi-lo>1e-10 and boxes<40000,(q['id'],order,lo,hi)
        mid=(lo+hi)/2
        todo.extend([(lo,mid),(mid,hi)])
    return boxes

if __name__=="__main__":
    cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json")) if q["group"]!="shallow"}
    counts=Counter()
    errors=[]
    for line in sys.stdin:
        row=json.loads(line)
        q=cases.pop(row["id"])
        counts[row["kind"]]+=1
        if row["printed"]:errors.append(compare(row,q))
        if row.get("s"):replay(row,q,FAMILY)
        else:
            assert row["kind"]=="excluded" and len(row["tested"])==27
            print(q["id"],sum(exclude(q,o) for o in product(A,repeat=3)))
    assert not cases
    print(counts,len(errors),sum(v>1e-8 for v in errors),max(errors))
