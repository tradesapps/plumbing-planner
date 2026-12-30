"""Audit the fixed upper family with bearing intervals, then replay each witness."""
import json
import sys
from mpmath import iv
from head_replay import check

iv.dps=22
I=iv.mpf
c=iv.sqrt(I(.5))
step=iv.sqrt(1/(iv.sqrt(I(2305))+1))
tilt=iv.atan2(step,iv.sqrt(.5-step*step))
cosine=48/iv.sqrt(I(2305))


def exclude(base,r):
    x,y,z=[base["upper"]["fixed"][1][k] for k in "xyz"]
    wall=base["low"]["wall"]
    length=abs(I(wall["stackX"])-x)
    width=I(wall["face"])
    pad=r["reserve"]
    printed=r["source"]=="print"
    a=I(1.125 if printed else 1.13)
    street=r["part"]=="323"
    stop=I(1.0625 if printed else 1.13) if street else a
    reach=I(3.375 if printed else 3.44)
    extra=I(1.875 if printed else 1.88) if street else a
    # Reflect the whole section where needed. Both signs are included.
    lo=max(1.5+pad,r["depth"][0])
    hi=min(wall["face"]-1.5-pad,r["depth"][1])
    if lo>hi:
        return 0
    todo=[(i,j,(lo,hi),(r["minimum"],24),(0,0) if street else (r["minimum"],24))
          for i in (-1,1) for j in (-1,1)]
    checked=0
    while todo:
        i,j,*bounds=todo.pop()
        checked+=1
        assert checked<=10000
        Z,L,R=[I(x) for x in bounds]
        d=2*a+L
        e=reach+extra+R
        side=(i*d+j*e)*step
        square=length**2+(Z-z)**2-side**2
        assert square>0
        yaw=iv.atan2(Z-z,length)-iv.atan2(side,iv.sqrt(square))
        elbow=I(z)+d*c*iv.sin(yaw+i*tilt)
        if elbow>width-1.25 or elbow<1.25:
            continue
        terminal=Z-e*c*iv.sin(yaw+j*tilt)
        lip=terminal-(stop+I(.687))*cosine*iv.sin(yaw)
        if any(v>width-1.25-pad or v<1.25+pad for v in (terminal,lip)):
            continue
        # Split on a different scale from the production checker.
        k=max(range(3),key=lambda k:(bounds[k][1]-bounds[k][0])*(5 if k==0 else 1))
        q,p=bounds[k]
        m=(q+p)/2
        assert q<m<p, (r,bounds)
        for half in [(q,m),(m,p)]:
            todo.append((i,j,*bounds[:k],half,*bounds[k+1:]))
    return checked


if __name__=="__main__":
    rows=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    example=next(row["packet"] for row in rows if row["packet"])
    count=trials=nodes=0
    for row in rows:
        r=row["request"]
        if row["status"]=="witness":
            p=row["packet"]
            check(p)
            u=p["upper"]
            assert u["fixed"]==example["upper"]["fixed"]
            assert u["source"]==r["source"] and u["tie"]["part"]==r["part"]
            assert u["link"]>=r["minimum"] and (r["part"]=="323" or u["tie"]["cut"]>=r["minimum"])
            assert r["depth"][0]-1e-9<=u["station"]["z"]<=r["depth"][1]+1e-9
            assert min(u["tie"]["bend"],u["tie"]["barrel"])>=r["reserve"]-1e-9
            count+=1
        elif row["status"]=="excluded":
            assert row["open"]==0
            nodes+=exclude(example,r)
            trials+=1
    print(count,"witnesses,",trials,"independent exclusions,",nodes,"bearing intervals,",len(rows)-count-trials,"unresolved")
