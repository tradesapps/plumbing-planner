"""Recover each pin in the vertical plane containing the two common directions."""
from math import atan2,asin,atan,hypot,dist,pi,cos,sin
import json,sys
from cross_b_check import inspect
from head_replay import pt,along,dot
count=passed=exports=0
reference=None
worst=0
for row in map(json.loads,sys.stdin):
    if "crossingB" in row:
        v=row["pins"]["wye"]
        tie=row["upper"]["tie"]
        for key,name in [("axis","branch"),("center","join"),("stop","branchStop")]:
            worst=max(worst,dist(pt(v[key]),pt(tie[name])))
        worst=max(worst,inspect(row,row["crossingB"]["vent"]))
        exports+=1
        continue
    count+=1
    if row["status"]=="conditional":passed+=1
    if reference is None:reference=row["parts"]
    assert row["parts"]==reference
    v=row["pin"]
    stop=pt(v["stop"])
    center=pt(v["center"])
    axis=tuple((b-a)/3.44 for a,b in zip(stop,center))
    assert dist(axis,pt(v["axis"]))<1e-10
    assert dist(center,(36,35.43719602623311+row["shift"],1.53125))<1e-10
    # Test the mirrored possibility by comparing angles, independently
    # of the projected length ratio used in the solver.
    start=(-16.970888731445122,25.88,2.1897610220809973)
    end=along(stop,axis,-1.88)
    d=tuple(b-a for a,b in zip(start,end))
    phi=abs(atan2(d[2],d[0])-atan2(axis[2],axis[0]))
    min_pitch=atan(1/48)
    assert cos(phi)>(1-sin(min_pitch))/cos(min_pitch)
    # Triangle angle at the first corner, interior angle at the
    # second corner and the sine law give both lengths.
    from math import acos
    length=dist(start,end)
    first=acos(dot(axis,d)/length)
    second=3*pi/4
    gap=length*sin(pi-second-first)/sin(second)
    run=length*sin(first)/sin(second)
    mid=along(start,axis,gap)
    direction=tuple((b-a)/run for a,b in zip(mid,end))
    rise=12*direction[1]/hypot(direction[0],direction[2])
    worst=max(worst,dist(direction,pt(row["axis"])),abs(gap-2.26-row["cut"]),abs(rise-row["grade"]))
assert count==357 and exports==3 and worst<1e-9
print(count,"orientations",passed,"clear",exports,"packets",worst)
