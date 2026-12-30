"""Independent angle check for the fixed terminal. Read scripts/tail-block.ts JSON."""
import json,sys
from math import atan,atan2,acos,sin,cos,tan,hypot
from cross_b_check import inspect
from head_replay import pt
v=json.load(sys.stdin)
t=v["original"]
X,Y,Z=pt(t["corner"])
x,y,z=pt(t["tube"]["a"])
high=pt(t["tube"]["b"])[1]
a,b,c=pt(t["axis"])
yaw=atan2(c,a)
def phi(p):
    grade=atan(p/12)
    return acos((1-sin(grade))/cos(grade))
near,far=phi(.25),phi(.26)
# Negative-bearing branch misses the very center section of the bore.
assert yaw-far<yaw-near<0
assert Z+(27.25-X)*tan(yaw-near)>pt(t["last"])[2]+.1125
lo,hi=yaw+near,yaw+far
assert 0<lo<hi<.1 and X>30 and z<Z
def gap(theta):
    return (Z-z)*cos(theta)+(x-X)*sin(theta)
assert 0<gap(hi)<gap(lo)<2.1375
assert 24.6<x-gap(lo)*sin(hi)<x<26.5
assert y<Y-(X-24.6)*.26/12/cos(hi)<Y<high
# Round the latest possible bend center outward. Beyond this point,
# even a perfectly centered section cannot fit at the near face.
assert 25.84<t["maxX"]<25.842
assert (26.5-25.842)**2+1.0625**2<1.25**2
assert hypot(max(abs(x-24.6),abs(x-25.842)),Z-z+(25.842-X)*tan(lo))<2.4375
assert t["status"]=="excluded" and v["alternate"]["open"]>0
p=v["witness"]
assert inspect(p,p["crossingB"]["vent"])<1e-8
print("Both yaws covered. Rotated witness replayed.")
