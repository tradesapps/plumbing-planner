"""Construct challenges backwards. No discovery code or discovered poses enter this file."""
from itertools import combinations
from math import atan,atan2,cos,sin,sqrt,pi,radians,degrees,hypot,dist
from pathlib import Path
from random import Random
import json,sys

A={22.5:.5,45:1.5,60:1.25}
D=(0,-1,0)
P=(36,3.9375,0)
def add(p,u,k=1):return tuple(x+k*y for x,y in zip(p,u))
def dot(u,v):return sum(x*y for x,y in zip(u,v))
def cross(a,b):return tuple(a[i-2]*b[i-1]-a[i-1]*b[i-2] for i in range(3))
def unit(v):return tuple(x/hypot(*v) for x in v)

# Cylinders have two end disks. A corner ball contributes one isotropic
# support. Check separating planes on a small independent set of directions.
def profile(centers,axes,seats,T):
    pieces=[]
    def pipe(a,b,u,r):return [(a,u,r),(b,u,r)]
    def wall(p,u,r):
        rx,ry=(r*sqrt(max(0,1-x*x)) for x in u[:2])
        return min(p[0]-28.75-rx,43.25-p[0]-rx,-.75-p[1]-ry,p[1]+12-ry)
    p=P
    clear=10
    for i,(c,s) in enumerate(zip(centers,seats)):
        u,v=axes[i:i+2]
        pieces.append(pipe(p,add(c,u,-s),u,1.1875))
        a,b=add(c,u,-s-.75),add(c,v,s+.75)
        body=[(c,(0,0,0),1.5)]+pipe(a,c,u,1.5)+pipe(c,b,v,1.5)
        clear=min(clear,*(wall(*k) for k in body))
        if clear<1e-5:return None
        pieces.append(body)
        p=add(c,v,s)
    pieces.append(pipe(p,T,axes[-1],1.1875))
    clear=min(clear,wall(T,axes[-1],1.1875))
    if clear<1e-5:return None
    directions=axes+[unit(add(u,v)) for u,v in zip(axes,axes[1:])]
    def high(group,n):
        return max(dot(p,n)+r*sqrt(max(0,1-dot(u,n)**2)) for p,u,r in group)
    for i,j in combinations(range(7),2):
        if j-i<2:continue
        gap=max(-high(pieces[i],n)-high(pieces[j],tuple(-x for x in n)) for n in directions)
        if gap<1e-5:return None
        clear=min(clear,gap)
    return clear

def construct(rng):
    turns=rng.choices(list(A),k=3)
    a,b,c=map(radians,turns)
    seats=[A[k] for k in turns]
    grade=rng.choice([.25,.25,.3125,.375,.5])
    alpha=atan(grade/12)
    w=(0,-sin(alpha),cos(alpha))
    # Begin at the receiving pipe. Swing the final upstream ray around
    # the socket, then intersect its cone with the first leg's latitude.
    t=rng.uniform(-pi/2,pi/2)
    v=(sin(c)*sin(t),-cos(c)*sin(alpha)-sin(c)*cos(t)*cos(alpha),
       cos(c)*cos(alpha)-sin(c)*cos(t)*sin(alpha))
    if -48*v[1]<hypot(v[0],v[2]):return
    k=(cos(b)+cos(a)*v[1])/(sin(a)*hypot(v[0],v[2]))
    if abs(k)>=1:return
    phi=atan2(v[0],v[2])+rng.choice([-1,1])*atan2(sqrt(1-k*k),k)
    u=sin(a)*sin(phi),-cos(a),sin(a)*cos(phi)
    axes=[D,u,v,w]
    assert all(abs(dot(x,y)-cos(radians(z)))<1e-10 for x,y,z in zip(axes,axes[1:],turns))
    gap=lambda:10**rng.uniform(-3,.38)
    d=max(3,seats[0]+seats[1]+1.5)+gap()
    e=max(3,seats[1]+seats[2]+1.5)+gap()
    h=-1.5-seats[0]-gap()
    first=(36,h,0)
    second=add(first,u,d)
    last=add(second,v,e)
    f=rng.uniform(9,35)
    T=add(last,w,f)
    if not (32<=T[0]<=40 and -10.81<=T[1]<0 and 4<=T[2]<=72):return
    overshoot=max(second[0]-max(36,T[0]),min(36,T[0])-second[0],0)
    clear=profile([first,second,last],axes,seats,T)
    if clear is None:return
    rolls=[]
    prev=(-1,0,0)
    for x,y in zip(axes,axes[1:]):
        n=unit(cross(x,y))
        rolls.append(degrees(atan2(dot(x,cross(prev,n)),dot(prev,n))))
        prev=n
    cuts=[P[1]-h-seats[0],d-sum(seats[:2]),e-sum(seats[1:]),f-seats[2]]
    scene=dict(x=36,startY=P[1],source="print",turns=turns,end=dict(zip(["x","y","z","grade"],[*T,grade])))
    answer=dict(rolls=rolls,cuts=cuts)
    return scene,answer,clear,overshoot,second[0]

def batch(seed,name,width_scale=1):
    rng=Random(seed)
    cases=[];answers={}
    for mode in ("free","close","return"):
        for i in range(12):
            for attempt in range(20000):
                r=construct(rng)
                if not r:continue
                s,build,clear,extra,x=r
                if mode=="return" and extra<.75:continue
                if mode=="close" and abs(s["end"]["x"]-36)>.5:continue
                gate=None
                if mode!="free":
                    width=[1/8,1/32,1/64][i%3]*width_scale
                    left=x-width*rng.uniform(.1,.9)
                    gate=dict(left=left,right=left+width)
                break
            else:raise ValueError("Unable to generate a case")
            key=name+str(len(cases)+1).zfill(2)
            cases.append(dict(id=key,group=mode,s=s,gate=gate))
            answers[key]=dict(build=build,margin=clear,overshoot=extra)
    for item in cases[:8]:
        # Same pose in plan. End depth 2.5–3 below deck datum leaves
        # less height than even the most favorable first two elbows.
        s=item["s"]
        end=dict(s["end"],y=-rng.uniform(2.5,3))
        cases.append(dict(id=name+str(len(cases)+1),group="shallow",s=dict(s,end=end),gate=None))
    return cases,answers
if __name__=="__main__":
    from triple_replay import report
    target=Path(sys.argv[1])
    target.mkdir(exist_ok=True,parents=True)
    # C and D have identical planted routes. D is a paired stress test
    # on the 24 close and returning targets, counted separately from C.
    batches=[("A",233013,1),("B",233917,1)]
    if sys.argv[2:]==["--holdout"]:
        batches=[("C",2331635,1),("D",2331635,1/64)]
    for name,seed,scale in batches:
        cases,answers=batch(seed,name,scale)
        if name=="D":
            cases=[q for q in cases if q["gate"]]
            answers={q["id"]:answers[q["id"]] for q in cases}
        for row in cases:
            if row["group"]=="shallow":continue
            out=report(dict(s=row["s"],build=answers[row["id"]]["build"]))
            gate=row["gate"]
            if gate:assert gate["left"]<out["positions"][1][0]<gate["right"]
        for suffix,data in zip(["inputs","answers"],[cases,answers]):
            path=target/(name+"-"+suffix+".json")
            with path.open("x") as stream:
                json.dump(data,stream,separators=(",",":"),sort_keys=True)
                stream.write("\n")
            print(path,len(data))
