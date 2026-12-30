"""Audit the between-mark trials by bearing intervals and world-plane support."""
from math import hypot
from mpmath import iv
import json
import sys
from head_replay import check, pt

I=iv.mpf
iv.dps=24
one=I(1)
c=iv.sqrt(.5)
s=one/iv.sqrt(2305)
h=48*s
side=iv.sqrt(s/(one+s))
tilt=iv.atan2(side,iv.sqrt(.5-side**2))


def check_boxes(row,seed,holes,allow=0):
    x,y,z=seed
    target=I(1.53125)+row["shift"]
    length=I(36)-x
    across=target-z
    bearing=iv.atan2(across,length)
    r=I(1.0125 if row["full"] else .95)
    todo=[(4.375,4.875)]
    checked=0

    def outside(a,b):
        if target<1.5 or target>2:
            return True
        first=I([a,b])+2*I("1.13")
        second=I("1.88")+I("3.44")
        offset=(first+second)*side
        yaw=bearing+iv.atan2(offset,iv.sqrt(length**2+across**2-offset**2))
        outx=h*iv.cos(yaw)
        outz=h*iv.sin(yaw)
        ux=c*iv.cos(yaw-tilt)
        uz=c*iv.sin(yaw-tilt)
        terminal=target-second*uz
        if any(v<1.25 or v>2.25 for v in (terminal,terminal-outz*I("1.817"))):
            return True
        for i,(xx,yy,zz) in enumerate(holes):
            for face in (-.75,.75):
                along=(I(xx)+face-x-first*ux)/outx
                dy=I(y)+I("1.13")+first*c+along*s-yy
                dz=I(z)+first*uz+along*outz-zz-(row["error"] if i==2 else 0)
                # Any fixed support direction certifies a whole interval
                # when its projected lower bound crosses the drilling circle.
                u,v=float(dy.mid),float(dz.mid)
                if hypot(u,v)<1e-12:
                    continue
                normal=iv.sqrt(I(u)**2+I(v)**2)
                ny,nz=u/normal,v/normal
                radius=r*iv.sqrt(one+((ny*s+nz*outz)/outx)**2)
                if ny*dy+nz*dz+radius>I(1.0625)+allow:
                    return True
        return False

    while todo:
        a,b=todo.pop()
        checked+=1
        if outside(a,b):
            continue
        assert checked<5000 and b-a>1e-11, (row,a,b)
        m=(a+b)/2
        todo.extend([(a,m),(m,b)])
    return checked


if __name__=="__main__":
    data=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    seed=pt(data["seed"])
    holes=list(map(pt,data["holes"]))
    found=missed=excluded=boxes=0
    for row in data["rows"]:
        if row["status"]=="excluded":
            assert not row["hits"] and row["open"]==0
            boxes+=check_boxes(row,seed,holes)
            excluded+=1
        elif row["status"]=="found":
            packet=row["packet"]
            check(packet)
            u=packet["upper"]
            assert pt(u["fixed"][1])==seed
            assert 4.375<=u["link"]<=4.875 and u["hand"]==u["tie"]["hand"]==-1
            assert u["tie"]["part"]=="323" and u["source"]=="table"
            assert abs(u["station"]["z"]-1.53125-row["shift"])<1e-9
            assert u["status"]=="conditional" or not row["full"]
            for i,(x,y,z) in enumerate(holes):
                assert pt(u["holes"][i]["p"])==(x,y,z+(row["error"] if i==2 else 0))
            found+=1
            missed+=int(row["hits"]==0)
    print(found,"verified solutions including",missed,"preset misses.",
          excluded,"exclusions by",boxes,"bearing boxes.",
          len(data["rows"])-found-excluded,"unresolved.")
