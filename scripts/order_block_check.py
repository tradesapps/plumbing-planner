"""Verify the terminal cut using angles, independently of the component bounds."""
from math import atan,atan2,asin,acos,pi,sqrt,cos,sin,dist,hypot
from itertools import product
import sys,json
from cross_b_check import inspect
from head_replay import pt
data=json.load(sys.stdin)
# Wye-side and far-side distances with negative for street spigot.
parts={"321":(1.13,1.13),"323":(-1.88,1.13),"323 reversed":(1.13,-1.88),
       "324":(.5,.5),"326":(-1.25,.5),"326 reversed":(.5,-1.25)}
def space(a,b):
    return abs(a)+abs(b)+(1.374 if min(a,b)>=0 else 0)
def legal(a,b):
    return max(a,b)>=0
pairs=[(k,l) for k,l in product(parts,repeat=2) if legal(parts[k][1],parts[l][0])]
def step(k,l):
    return space(parts[k][1],parts[l][0])
all_min=min(step(k,l) for k,l in pairs)
first_min=min(step(k,l) for k,l in pairs if k=="323")
assert all_min==1.75 and first_min==2.38
for i,q in enumerate(data["cases"]):
    x,y,z=pt(q["corner"])
    sx,sy,sz=pt(q["stop"])
    a,b,c=pt(q["axis"])
    assert abs(b-sqrt(.5))<1e-10 and dist((x,y,z),(sx-a*1.88,sy-b*1.88,sz-c*1.88))<1e-9
    hole,height,_=pt(q["last"])
    floor=height-(2.125-1.9)/2
    assert abs(q["available"]-(sy-floor))<1e-9
    # Enumerate all seat combinations for which a second bend is needed.
    tested=[]
    for k,l in pairs:
        lift=space(0,parts[k][0])/sqrt(2)
        if k.startswith(("324","326")):
            lift+=step(k,l)*sin(pi/8)
        if lift<=sy-floor:tested.append(k)
    assert set(tested)=={"323"}
    assert atan(.225/1.5)<pi/8
    # Solve azimuth extrema from the two inclinations at either end.
    # Bound using a looser minimum X so the independent arithmetic need
    # not rely on outward rounding of the same square root.
    assert sqrt(1.25**2-1.0625**2)>.658
    span=x-28.658
    ymax=(y-floor-(28.658-hole)/48)/first_min
    theta=atan2(c,a)
    max_yaw=acos((1-ymax)/sqrt(1-ymax*ymax))
    assert z-first_min*sqrt(1-ymax*ymax)*sin(theta)>2.25
    # Positive yaw branch, angular distance to X bounded at either end.
    edge=max(abs(theta),abs(theta+max_yaw))
    alpha=acos(cos(edge)*cos(asin(ymax)))
    assert alpha+atan(.15)<pi/8
    assert alpha+pi/4<pi/2
    need=first_min*cos(alpha)+sqrt(all_min**2-(y-floor)**2-1)
    assert need>span
    assert q["status"]==("excluded" if i==0 else "found")
    print(i,len(pairs),"seat pairs, angle headroom",22.5-(alpha+atan(.15))*180/pi,"X shortage",need-span)
p=data["witness"]
assert inspect(p,p["crossingB"]["vent"])<1e-8
