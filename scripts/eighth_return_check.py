"""A second bound based on charging the net distance in the horizontal plane."""
from itertools import product
import json,sys
from mpmath import iv
from four_return_check import check,A,cases

row=json.load(sys.stdin)
assert row["id"]=="B05" and row["minimumExposed"]==.125
print("lower",check(row))
iv.dps=26
n=iv.mpf
T=cases["B05"]["s"]["end"]
assert T["grade"]==.25
deg=iv.pi/180
cos=lambda a:iv.cos(a*deg)
sin=lambda a:iv.sin(a*deg)
x=36-n(T["x"])
z=n(T["z"])
total=iv.sqrt(x*x+z*z)
h=1/iv.sqrt(n(2305))
stops={a:n(str(v)) for a,v in A.items()}
def link(a,b):return stops[a]+stops[b]+n("1.646")
def first(a):return n("1.5")+stops[a]+n(T["y"])
# With only two turns, the outlet fixes the intermediate forward
# component. Close the sideways displacement to recover the distance.
pairs=0
for a,b in product(A,repeat=2):
    f=(cos(b)-h*cos(a))/(48*h)
    lateral=sin(a)**2-f*f
    if lateral<0:continue
    assert lateral>0
    d=x/iv.sqrt(lateral)
    assert d<link(a,b) or first(a)+d*cos(a)+(z-d*f)/48>0
    pairs+=1

# For any longer route reserve a mandatory chunk on each of the first
# two links. Its direction is unknown. Bound the resultant horizontal
# projection by the law of cosines with maximum admissible second tilt.
short=[]
for a,b,c in product(A,repeat=3):
    d,e=link(a,b),link(b,c)
    down=d*cos(a)+(cos(a+b) if a+b<90 else h)*e
    ray2=d*d+e*e+2*d*e*cos(b)
    run=iv.sqrt(ray2-down**2)
    need=first(a)+down+(total-run)/48
    assert need>0
    short.append(need)
assert row["bound"]["excluded"] and all(t["pairClosed"] for t in row["bound"]["rows"])
assert 0<row["bound"]["least"]<=min(short)
print(pairs,"real two-bend cones, 27 prefixes, minimum excess",min(short))
