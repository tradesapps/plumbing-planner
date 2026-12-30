"""Independent pitch-space bound for an installed offset and the original wye."""
import sys,json
from math import atan2,atan,acos,cos,sin,tan,pi,dist,hypot
from head_replay import pt,along,dot
v=json.load(sys.stdin)
pin=v["pin"]
u=pt(pin["axis"])
X,Y,Z=along(pt(pin["stop"]),u,-1.88)
x,y,z=pt(v["tube"]["a"])
upper=pt(v["tube"]["b"])
assert (x,z)==upper[::2]
yaw=atan2(u[2],u[0])
def phi(p):
    a=atan(p/12)
    return acos((1-sin(a))/cos(a))
lo=yaw+phi(.25)
hi=yaw+phi(.26)
# Plan azimuth increases with grade. The same hand must turn toward
# the side containing the stack. A mirror would be beyond that heading.
d=atan2(Z-2.1897610220809973,X+16.970888731445122)
assert yaw<d<lo<hi<pi/2 and x<X and z<Z
def separation(a):
    return (Z-z)*cos(a)+(x-X)*sin(a)
# Positive and decreasing. All normal feet are inside both spans.
assert 0<separation(hi)<separation(lo)<2.1375-1e-5
assert 23<x-separation(lo)*sin(hi)<=x<25<X-2
assert -16.97+8<23 and y<Y-.26/12*(X-23)/cos(hi)<Y<upper[1]
assert v["cover"]["status"]=="excluded"
worst=0
for r in v["rows"]:
    a=pt(r["first"])
    assert abs(a[1]-25.88-r["lift"])<1e-10
    ray=tuple(b-c for b,c in zip((X,Y,Z),a))
    L=dist((X,Y,Z),a)
    angle=acos(dot(ray,u)/L)
    cut=L*sin(pi/4-angle)/sin(pi/4)-2.26
    b=along(a,u,cut+2.26)
    grade=12*(Y-b[1])/hypot(X-b[0],Z-b[2])
    gap=separation(atan2(Z-b[2],X-b[0]))-2.1375
    worst=max(worst,abs(cut-r["cut"]),abs(grade-r["pitch"]),abs(gap-r["gap"]))
assert worst<1e-9 and len(v["rows"])==129
print("129 riser comparisons",worst,"minimum overlap",2.1375-separation(lo))
