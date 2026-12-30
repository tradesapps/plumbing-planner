"""Independent linear programs in absolute cut coordinates for fixed elbow rolls."""
from math import cos,sin,radians
from itertools import product
from collections import Counter
import json,sys
from scipy.optimize import linprog
from freeze_returns import A as printed
from four_return_check import replay_chain,A as family

def axes(row):
    f,r,n=(0,-1,0),(0,0,1),(-1,0,0)
    def rotate(a,b,theta):return tuple(cos(theta)*u+sin(theta)*v for u,v in zip(a,b))
    result=[f]
    for bend,roll in zip(row["turns"],row["rolls"]):
        b,t=radians(bend),radians(roll)
        r,n=rotate(r,n,t),rotate(n,r,-t)
        f,r=rotate(f,r,b),rotate(r,f,-b)
        result.append(f)
    return result

def interval(q,row,d,source,ball):
    rays=axes(row)
    table=family if source=="family" else printed
    legs=[table[a] for a in row["turns"]]
    target=q["s"]["end"]
    initial=[36,3.9375,0]
    rhs=[]
    for j,k in enumerate("xyz"):
        paid=sum((u[j]+v[j])*a for u,v,a in zip(rays,rays[1:],legs))
        rhs.append(target[k]+d[j]-initial[j]-paid)
    # Coordinates of center 2 depend only on cut 2, not drop length.
    gate=q["gate"]
    G=H=None
    if gate:
        x=rays[1][0]
        mid=36+x*(legs[0]+legs[1])
        g=[0,x]+[0]*(len(rays)-2)
        G=[g,[-v for v in g]]
        H=[gate["right"]-mid,mid-gate["left"]]
    low=max(5.4375,6.1875-legs[0] if ball else 0)
    bounds=[(low,None)]+[(1.75,None)]*(len(rays)-2)+[(.75,None)]
    values=[]
    for sense in [1,-1]:
        res=linprog([sense]+[0]*(len(rays)-1),A_eq=list(zip(*rays)),b_eq=rhs,A_ub=G,b_ub=H,bounds=bounds,method="highs")
        if res.status==2:return None
        assert res.success,res.message
        values.append(res.x[0])
    return values

def bounds(q,row,ball):
    ranges=[]
    for d in product([-1/16,1/16],repeat=3):
        for src in ("family","print"):
            test=interval(q,row,d,src,ball)
            if test is None:return "corner",None,None
            ranges.append(test)
    lo=max(a for a,b in ranges)
    hi=min(b for a,b in ranges)
    return ("incompatible" if lo>hi+1e-7 else "possible"),lo,hi

if __name__=="__main__":
    cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json")) if q["group"]!="shallow" and q["id"]!="B05"}
    counts=Counter()
    replays=0
    for row in map(json.loads,sys.stdin):
        q=cases.pop(row["id"])
        status=row["status"]
        outcome,lo,hi=bounds(q,row,False)
        if status=="profile":
            assert outcome=="possible"
            outcome,lo,hi=bounds(q,row,True)
        counts[status,outcome,row["held"]]+=1
        if status in ("conflict","profile"):
            assert outcome==("corner" if row["outer"]["one"] else "incompatible"),q["id"]
            for side,idx in [("low",0),("high",1)]:
                limit=row["outer"][side]
                v=interval(q,row,limit["d"],limit["source"],status=="profile")
                if v is not None:assert (-1 if idx else 1)*(v[idx]-limit["value"])>=-1e-7
        elif status=="verified":
            assert outcome=="possible" and lo<=row["selected"]<=hi
            for ref in row["verified"]:
                source=ref["source"]
                assert len(ref["plans"])==8
                for p in ref["plans"]:
                    end=q["s"]["end"].copy()
                    for k,x in zip("xyz",p["d"]):end[k]+=x
                    assert p["build"]["cuts"][0]==row["selected"]
                    assert p["s"]["turns"]==row["turns"] and p["build"]["rolls"]==row["rolls"]
                    replay_chain(p,q|{"s":q["s"]|{"end":end}},source,family if source=="family" else printed,ref["normals"])
                    replays+=1
    assert not cases
    print(counts,replays,"verified corners")
