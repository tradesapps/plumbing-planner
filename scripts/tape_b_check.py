"""Find the allowed angle from intersections on a circle of fixed cut radius."""
from math import hypot,sin,cos,pi,sqrt,atan2,degrees
from collections import Counter
import json,sys
from cross_b_check import inspect

def radius_check(rows):
    seen=set()
    checks=Counter()
    # Coordinates in the plan section, increasing right and back.
    k=(2.192403515432601-1.3273065841911065)/(31.171436210212534+11.05416574438096)
    z=1.3273065841911065+(23.578125+11.05416574438096)*k
    h=hypot(k,1)
    minimum=1.75+2.1375*h-z
    for row in rows:
        t=row["tape"]
        seen.add((t["ticks"],t["mark"]))
        r=(1+t["ticks"]/16)*sin(pi/8)
        # Wall and stud bound the sideways leg. Intersect the vent
        # offset line with the circle and retain the first quadrant.
        hi=min(r,25-23.578125)
        lo=sqrt(max(0,r*r-1.84375**2))
        foot=minimum/h**2
        delta=sqrt(r*r-(minimum/h)**2)/h
        lo=max(lo,k*foot-delta)
        hi=min(hi,k*foot+delta)
        bearing=lambda x:degrees(atan2(x,sqrt(max(0,r*r-x*x))))
        assert abs(bearing(lo)-t["min"])<1e-9 and abs(bearing(hi)-t["max"])<1e-9
        assert t["open"]==(lo<=hi)
        if t["step"]:
            valid=[i*t["step"] for i in range(int(90/t["step"])+1) if lo<=r*sin(i*t["step"]*pi/180)<=hi]
        else:
            valid=lo<=hi
        assert bool(row["packet"])==bool(valid)
        if valid:
            inspect(row["packet"])
            checks[t["mark"]]+=1
    assert len(rows)==len(seen)==63
    print(checks)

if __name__=="__main__":
    radius_check(json.load(sys.stdin))
