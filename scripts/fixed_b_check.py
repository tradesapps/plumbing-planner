"""Check heights from forward lengths and finite segments, independently of the inversion."""
from collections import Counter
from math import dist,hypot,sqrt
import sys,json
from head_replay import radial,pt
from cross_b_check import inspect

pin=None
tests=Counter()
worst=0
def vector(a,b):
    return tuple(j-i for i,j in zip(a,b))
def dot(a,b):
    return sum(i*j for i,j in zip(a,b))
for row in map(json.loads,sys.stdin):
    mark=pt(row["station"])
    error=[dist(mark,(36,35.43719602623311+row["shift"],1.53125))]
    start,turn,end=[pt(row[k]) for k in ("first","corner","third")]
    error.append(dist(start,(-16.970888731445122,25.88,2.1897610220809973)))
    out=pt(row["out"])
    error.extend([abs(dot(out,out)-1),abs(out[1]*12-row["pitch"]*hypot(out[0],out[2]))])
    for a,b,length in ((start,turn,2.26+row["cut"]),(end,mark,5.32)):
        v=vector(a,b)
        error.extend([abs(dist(a,b)-length),abs(v[1]-length/sqrt(2)),abs(dot(v,out)-length/sqrt(2))])
        assert v[2]*out[0]-v[0]*out[2]<0
    a,b=map(pt,row["vent"])
    for p,q,expect in ((turn,a,1.13),(b,end,1.13),(a,b,dist(a,b))):
        error.append(dist(vector(p,q),[expect*t for t in out]))
    holes=row["holes"]
    def beyond(od):
        return 1.0625-max(radial((h["x"]+s,h["y"],h["z"]),a,out,od) for h in holes for s in (-.75,.75))
    pipes=row["pipes"]
    if pin is None:pin=pipes,holes
    assert holes==pin[1]
    if row["held"]:assert pipes==pin[0]
    lower,upper=map(pt,[pipes[2]["a"],pipes[2]["b"]])
    assert lower[::2]==upper[::2]
    # Minimize plan distance by ternary subdivision along A. Verify
    # the resulting height is inside the finite vertical piece of B.
    lo,hi=0,dist(a,b)
    at=lambda s:tuple(i+s*j for i,j in zip(a,out))
    separation=lambda s:dist(at(s)[::2],lower[::2])
    for _ in range(86):
        l,r=(2*lo+hi)/3,(2*hi+lo)/3
        if separation(l)<separation(r):hi=r
        else:lo=l
    assert lower[1]<at(lo)[1]<upper[1]
    gap=separation(lo)-2.1375
    error.append(abs(gap-row["gap"]))
    state="wood" if beyond(1.9)<0 else "collision" if gap<0 else "allowance" if beyond(2.025)<0 else "conditional"
    tests[state]+=1
    assert state==row["status"]
    p=row["packet"]
    assert bool(p)==(state=="conditional")
    if p:
        assert p["crossingB"]["pipes"]==pipes and p["pins"]["holes"]==holes
        error.append(inspect(p,row["vent"]))
    worst=max(*error,worst)
assert sum(tests.values())==(714 if "--rise" in sys.argv else 258) and worst<1e-8
print(dict(tests),worst)
