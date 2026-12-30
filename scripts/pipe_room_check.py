"""Replay measured exposures. Independently sweep backwards from the outlet for gated negatives."""
import json, sys
from collections import Counter
from itertools import product
from mpmath import iv
from triple_replay import report
from freeze_returns import profile,unit,add,P,A
iv.dps=23
N=iv.mpf

def pin(x):
    return N(x)+N(["-1e-12","1e-12"])

def rejects(theta,s,gate,order,gap):
    end=s["end"]
    slope=pin(end["grade"])/12
    normal=iv.sqrt(1+slope**2)
    a,b,c=(N(t)*iv.pi/180 for t in order)
    # The middle center must be right of the inlet and the outlet to its
    # left. Only the negative-X half of the outlet cone can return.
    left=pin(gate["left"])-36
    right=pin(gate["right"])-36
    delta=pin(end["x"])-36
    assert left>0 and delta<0 and s["x"]==36
    vx=-iv.sin(c)*iv.sin(theta)
    vy=-(iv.cos(c)*slope+iv.sin(c)*iv.cos(theta))/normal
    vz=(iv.cos(c)-iv.sin(c)*iv.cos(theta)*slope)/normal
    fall=1/iv.sqrt(N(2305))
    if -vy<fall:return True
    h2=1-vy**2
    if not h2>0:return False
    along=iv.cos(b)+vy*iv.cos(a)
    rad=iv.sin(a)**2*h2-along**2
    if rad<0:return True
    root=iv.sqrt(N([0,rad.b]) if rad.a<0 else rad)
    faces=[N(A[t])+.75 for t in order]
    dmin=faces[0]+faces[1]+gap
    emin=faces[1]+faces[2]+gap
    available=-pin(end["y"])-pin(end["z"])*slope-.75-faces[0]
    # Spend only the depth available before the terminal, using
    # nonnegative vertical drops and at least a 1/48 grade.
    raw=-pin(end["y"])-.75-faces[0]
    if (-vx)*raw/fall<left-delta:return True
    for sign in (-1,1):
        ux=(along*vx+sign*root*vz)/h2
        uz=(along*vz-sign*root*vx)/h2
        if ux*raw/iv.cos(a)<left:continue
        if not (ux>0 and vx<0):return False
        # Let m denote lateral position of the middle center relative to
        # the inlet. Depth cost is affine in m. Clip m by both mouth gaps.
        low=max(left.a,(dmin*ux).a,(delta-emin*vx).a)
        if low>right:continue
        def expensive(m):
            d=m/ux
            e=(delta-m)/vx
            return d*(iv.cos(a)-slope*uz)+e*(-vy-slope*vz)>available
        if expensive(low) and expensive(right):continue
        return False
    return True

def exclude(q,order,gap):
    todo=[(0,1)]
    boxes=0
    while todo:
        lo,hi=todo.pop()
        boxes+=1
        if rejects(N([lo,hi])*iv.pi,q["s"],q["gate"],order,gap):continue
        assert hi-lo>1e-9 and boxes<20000,(q["id"],order,lo,hi)
        mid=(lo+hi)/2
        todo.extend([(lo,mid),(mid,hi)])
    return boxes

if __name__=="__main__":
    cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json")) if q["group"]!="shallow"}
    counts=Counter()
    seen=set()
    negatives=set()
    for line in sys.stdin:
        item=json.loads(line)
        key=item["id"]
        gap=item["gap"]
        q=cases[key]
        counts[gap,item["kind"]]+=1
        assert (key,gap) not in seen and gap in (1/16,1/8,1/4)
        seen.add((key,gap))
        if "build" not in item:
            assert item["kind"]=="excluded" and len(item["tested"])==27
            assert all(v["status"]=="excluded" for v in item["tested"])
            negatives.add(key)
            continue
        s=item["s"]
        assert q["s"]|{"turns":s["turns"]}==s
        positions=report(item)["positions"]
        assert min(item["build"]["cuts"][1:3])>=1.5+gap
        if q["gate"]:assert q["gate"]["left"]<=positions[1][0]<=q["gate"]["right"]
        target=tuple(s["end"][k] for k in "xyz")
        pts=[P]+positions+[target]
        axes=[unit(add(b,a,-1)) for a,b in zip(pts,pts[1:])]
        assert profile(positions,axes,[A[t] for t in s["turns"]],target),(key,gap)
    assert len(seen)==216
    print(counts)
    for key in sorted(negatives):
        print(key,sum(exclude(cases[key],order,1/16) for order in product(A,repeat=3)),"intervals at 1/16 inch")
