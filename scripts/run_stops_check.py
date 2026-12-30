"""Preserve the run height by repeated projection, independent of quadratic solve."""
import json,sys
from math import dist,hypot
from collections import Counter
from vent_between_check import N,iv,X,Z,c,bearing,start,holes,pin
from cross_b_check import pt,inspect
from head_replay import radial

def excluded(lo,hi,depth,y,od,error):
    rise=N([lo,hi])/12
    inc=iv.atan2(rise,1)
    cosbank=(1-iv.sin(inc))/iv.cos(inc)
    bank=iv.atan2(iv.sqrt(1-cosbank**2),cosbank)
    # Any solution satisfies this map. Reapplying it to an enclosure
    # still encloses all solutions, with no root selection or convergence test.
    total=N(["4.375","4.875"])+N("7.58")
    for _ in range(6):
        across=total*c*iv.sin(bank)
        straight=iv.sqrt(X*X+Z*Z-across*across)-total*c*cosbank
        total=(pin(y)-pin(start[1])-N("1.13")-straight*rise)/c
    across=total*c*iv.sin(bank)
    direction=bearing+iv.atan2(across,iv.sqrt(X*X+Z*Z-across*across))
    length=total-N("5.32")
    x=pin(start[0])+length*c*iv.cos(direction-bank)
    h=pin(start[1])+N("1.13")+length*c
    z=pin(start[2])+length*c*iv.sin(direction-bank)
    sz=iv.tan(direction)
    sy=rise/iv.cos(direction)
    assert 0<sz<N(".03") and x+N("1.13")<11
    if depth is not None and z+(25-x)*sz+pin(depth)-N("1.5")<N("2.1375")/iv.cos(direction):
        return True
    for hx,hy,hz in holes:
        for s in (-.75,.75):
            dy=h+(hx+s-x)*sy-pin(hy)
            dz=z+(hx+s-x)*sz-pin(hz)
            radius=iv.sqrt(dy**2+dz**2)
            if radius>0:
                normal=(dy*sy+dz*sz)/radius
                if radius+od/2*iv.sqrt(1+normal**2)>N("1.0625")-error:
                    return True
    return False


def cover(depth,y,od=N('2.025'),error=0):
    todo=[(.25,.26)]
    n=0
    while todo:
        a,b=todo.pop()
        n+=1
        if excluded(a,b,depth,y,od,error):
            continue
        assert n<20000 and b-a>1e-11
        m=(a+b)/2
        todo.extend([(a,m),(m,b)])
    return n


if __name__=="__main__":
    count=Counter()
    worst=0
    boxes=0
    for row,baseline in zip(map(json.loads,sys.stdin),map(json.loads,open(sys.argv[1])),strict=True):
        p=row["request"]
        assert p==baseline["request"] and row["changed"]["locks"]["drop"]==baseline["drop"]
        assert row["status"] in ("pass","allowance")
        count[row["status"]]+=1
        packet=row["packet"] or row["diagnostic"]
        assert bool(row["packet"])==(row["status"]=="pass")
        a,b=row["a"],row["b"]
        # When the wye cannot rotate, project onto the fixed diagonal
        # and its normal plane. The 45 degree straight has equal components.
        u=pt(a["branch"])
        delta=tuple(t-i for t,i in zip(pt(a["third"]),(start[0],start[1]+1.13,start[2])))
        projection=sum(i*j for i,j in zip(u,delta))
        spacing=projection-dist(delta,tuple(v*projection for v in u))
        direction=tuple(t-spacing*v for t,v in zip(delta,u))
        assert abs(spacing-2.26-p["cut"])<1e-10
        assert abs(12*direction[1]/hypot(direction[0],direction[2])-.25)<1e-10
        end=baseline["vent"]["ends"][1]
        rise=1/48
        y=end[1]+1.13*rise/hypot(1,rise)+5.32*2**-.5
        assert abs(a["join"]["y"]-y)<1e-10 and b==packet["upper"]["tie"]
        for k in ["join","above","below"]:
            worst=max(worst,dist(pt(a[k]),pt(b[k])))
        worst=max(worst,inspect(packet,packet["crossingB"]["vent"]))
        w=pt(packet["wallB"]["wall"])
        assert list(w)==baseline["drop"][0]
        assert dist((w[0],w[1]-packet["wallB"]["beforeBends"][0],w[2]),baseline["drop"][1])<1e-10
        startV,endV=map(pt,packet["crossingB"]["vent"])
        axis=tuple((j-i)/dist(startV,endV) for i,j in zip(startV,endV))
        def gap(od):
            return 1.0625-max(radial((x+s,h,z),startV,axis,od) for x,h,z in holes for s in (-.75,.75))
        assert gap(1.9)>0 and (gap(2.025)>0)==bool(row["packet"])
        if not row["packet"]:
            boxes+=cover(p["depth"],y)
    assert sum(count.values())==125 and worst<1e-9
    print(count,boxes,"independent grade boxes",worst,"max error")
